# CampAR — Actor 3: APIFY ML (`campar-ml-actor`)

Actor público de **inferencia pura de Machine Learning** del ecosistema **CampAR** (Producto 2). Consume los lotes limpios generados por `campar-etl-actor`, carga el modelo hedónico pre-entrenado `terrascout_pipeline.pkl` sobre `log(precio_m2_usd)` (`Ensemble 2×ExtraTrees + GradientBoosting + HistGradientBoosting`), estima el valor justo en `USD/m²`, aplica las reglas ambientales y comerciales de `config/business_rules.json` y detecta oportunidades reales de arbitraje inmobiliario sin reentrenar en la nube.

---

## ¿Qué hace este Actor?

1. **Solo inferencia (sin reentrenamiento en producción):** separa estrictamente el entrenamiento offline (`src/training.py` / notebook `02_modelado_hedonico.ipynb`) de la ejecución liviana en Apify Cloud.
2. **Feature engineering espacial y textual (`preprocessing.py`):** corrige localidades sin GPS por alias, calcula `log1p(superficie_m2)`, distancias a los 16 centroides de Calamuchita y Punilla y señales textuales de infraestructura.
3. **Valuación hedónica y scoring de arbitraje (`tooling_business.py`):**
   * Estima `precio_modelo_m2` y `precio_modelo_total_usd`.
   * Calcula `gap_arbitraje_pct = (precio_modelo_m2 - precio_m2_usd) / precio_modelo_m2 * 100`.
   * Marca `es_oportunidad_ml = true` únicamente cuando `gap_arbitraje_pct >= 20%`, `pendiente_media_grados <= 12°` y `riesgo_ambiental != "ALTO"`.
   * Agrega `flag_revision = "REVISAR"` cuando `gap_arbitraje_pct >= 50%` (posible error de publicación) y deduplica alertas previas mediante `ids_ya_alertados`.
4. **Métricas y resumen listo para Telegram/Email:** publica `metricas_producto2.json` con `resumen_telegram`, hashes SHA-256 y URLs firmadas.

---

## Input (Parámetros de entrada)

Todos los campos son opcionales según [`.actor/input_schema.json`](./.actor/input_schema.json). Si no se especifican, utiliza los insumos reales y el modelo embebido/local de `fallback_data/` y `models/`.

| Campo | Tipo | Requerido | Default | Descripción |
| :--- | :--- | :---: | :--- | :--- |
| `dataset_limpio_url` | `string` | No | `""` | Link de Google Drive, URL del KV Store de `campar-etl-actor` o ruta local de `dataset_limpio.csv`. |
| `rules_json_url` | `string` | No | `""` | URL o ruta de `config/business_rules.json` (umbrales de arbitraje y reglas ambientales). |
| `model_pkl_url` | `string` | No | `""` | URL o ruta al modelo serializado `terrascout_pipeline.pkl` para inferencia pura. |
| `ids_ya_alertados` | `array<string>` | No | `—` | Lista opcional de `id_registro` ya alertados previamente para marcar `ya_alertada` y evitar duplicados. |
| `kv_store_id` | `string` | No | `""` | ID de Apify Key-Value Store origen para leer `dataset_limpio` o `.pkl` vía SDK sin HTTP externo. |
| `dataset_limpio_kv_key` | `string` | No | `""` | Clave dentro del Key-Value Store (ej. `dataset_limpio.csv`). |
| `model_pkl_kv_key` | `string` | No | `""` | Clave dentro del Key-Value Store (ej. `terrascout_pipeline.pkl`). |
| `dataset_id` | `string` | No | `""` | ID de Apify Dataset de entrada (ej. el emitido por `campar-etl-actor`). |
| `records` | `array` | No | `—` | Registros limpios pasados directamente en JSON dentro de `Actor.get_input()`. |

### Ejemplo de Input JSON

```json
{
  "dataset_limpio_url": "https://api.apify.com/v2/key-value-stores/<ETL_KV_STORE_ID>/records/dataset_limpio.csv?signature=...",
  "model_pkl_url": "https://raw.githubusercontent.com/<USUARIO>/<REPO>/main/models/terrascout_pipeline.pkl",
  "ids_ya_alertados": ["MLA1473773319"]
}
```

---

## Output (Salidas: Dataset + Key-Value Store)

Definido en [`.actor/output_schema.json`](./.actor/output_schema.json) y [`.actor/dataset_schema.json`](./.actor/dataset_schema.json):

| Artefacto | Almacenamiento | Descripción |
| :--- | :--- | :--- |
| `items` (`overview`) | **Apify Dataset** | Lotes evaluados con valuación ML, `gap_arbitraje_pct`, `es_oportunidad_ml` y `flag_revision`. |
| `predicciones_producto2.csv` | **Key-Value Store** | Predicciones completas para todos los lotes del lote de entrada. |
| `oportunidades_producto2.csv` | **Key-Value Store** | Subconjunto filtrado de oportunidades válidas (`es_oportunidad_ml = true`) ordenado por `gap_arbitraje_pct`. |
| `metricas_producto2.json` | **Key-Value Store** | Resumen cuantitativo, `resumen_telegram`, `artifacts_sha256` y `public_urls`. |

### Campos de salida por lote evaluado

* `id_registro`, `valle_corredor`, `barrio_localidad`, `precio_usd`, `superficie_m2`, `precio_m2_usd`
* `precio_modelo_m2` (`float`): valor justo estimado por el ensemble hedónico en `USD/m²`.
* `precio_modelo_total_usd` (`float`): valuación total estimada (`precio_modelo_m2 × superficie_m2`).
* `gap_arbitraje_pct` (`float`): porcentaje de subvaluación `(precio_modelo_m2 - precio_m2_usd) / precio_modelo_m2 × 100`.
* `es_oportunidad_ml` (`boolean`): `true` si `gap >= 20%`, `pendiente <= 12°` y `riesgo_ambiental != "ALTO"`.
* `flag_revision` (`string`): `"REVISAR"` si `gap_arbitraje_pct >= 50%`, caso contrario `"OK"`.
* `pendiente_media_grados`, `riesgo_ambiental`, `url_publicacion`.

### Ejemplo de ítem de salida (Dataset)

```json
{
  "id_registro": "MLA1987654321",
  "valle_corredor": "Valle de Calamuchita",
  "barrio_localidad": "Los Reartes",
  "precio_usd": 22000.0,
  "superficie_m2": 1200.0,
  "precio_m2_usd": 18.33,
  "precio_modelo_m2": 26.80,
  "precio_modelo_total_usd": 32160.0,
  "gap_arbitraje_pct": 31.60,
  "es_oportunidad_ml": true,
  "flag_revision": "OK",
  "pendiente_media_grados": 5.4,
  "riesgo_ambiental": "BAJO",
  "url_publicacion": "https://terreno.mercadolibre.com.ar/MLA-1987654321"
}
```

---

## Costos y Consumo en Apify

`campar-ml-actor` ejecuta inferencia **100% en CPU** sobre un ensemble tabular serializado (`scikit-learn`), sin GPU ni llamadas a APIs pagas de LLMs. En Apify se cobra por **Compute Units (CU)** (`1 CU = 1 GB RAM × 1 hora`, tarifa de referencia `~$0.30 USD/CU` en plan Starter; el plan gratuito incluye **`$5 USD/mes`**).

Medición real sobre los **`894` registros** de `dataset_limpio.csv` con `models/terrascout_pipeline.pkl`:

| Concepto | Inferencia en producción (`campar-ml-actor`) |
| :--- | :--- |
| **Memoria pico medida / recomendada** | **`412.3 MB` RAM pico** → `512 MB – 1 GB` (`1 vCPU`, sin GPU) |
| **Tiempo por corrida** | **`0.31 s`** local / **`~10 s`** en Apify Cloud (con *cold-start*) |
| **Consumo en Apify (`~$0.30/CU`)** | **`~0.0028 CU`** *(1 GB × 10 s)* |
| **Costo estimado por corrida** | **`~USD 0.0008`** |
| **Costo estimado por 1.000 registros** | **`< USD 0.001`** |
| **Pipeline unificado (ETL + EDA + ML)** | `~0.0085 CU` ≈ **`USD 0.0025`** por ejecución completa |

---

## Cómo ejecutarlo

* **Desde Apify Console:** buscá `campar-ml-actor` (ID desplegado: `9bGh3PnH5lMWm3cjc`), cargá `dataset_limpio_url` y `model_pkl_url` (o dejalo vacío para usar el fallback real) y hacé clic en **Start**.
* **Desde Apify CLI:**
  ```bash
  cd actors/apify_ml
  apify push   # publicar en tu cuenta de Apify
  apify run    # ejecutar localmente
  ```
* **Desde API REST / n8n:**
  ```bash
  curl -X POST "https://api.apify.com/v2/acts/9bGh3PnH5lMWm3cjc/run-sync-get-dataset-items?token=<APIFY_TOKEN>" \
    -H "Content-Type: application/json" \
    -d '{"dataset_limpio_url": "<URL_DATASET_LIMPIO>", "model_pkl_url": "<URL_PKL>"}'
  ```

### Ecosistema CampAR
1. **`campar-georadar-actor`** ([`terrascout_actor/`](../../terrascout_actor/README.md)): Extracción cruda y NLP de servicios/quejas.
2. **`campar-etl-actor`** ([`actors/apify_etl/`](../apify_etl/README.md)): Limpieza, normalización USD/m², IQR y JOIN espacial Haversine.
3. **`campar-eda-actor`** ([`actors/apify_eda/`](../apify_eda/README.md)): Estadísticas, correlaciones y tablas para Looker Studio.
4. **`campar-ml-actor`** (`actors/apify_ml/`): Inferencia hedónica ML y alertas de arbitraje.
