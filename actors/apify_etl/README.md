# CampAR — Actor 1: APIFY ETL (`campar-etl-actor`)

Actor público del ecosistema **CampAR** encargado de la etapa **Extract, Transform & Load (ETL)** geoespacial para terrenos turísticos en las **Sierras de Córdoba (Valles de Calamuchita y Punilla)**. Convierte los archivos crudos de Mercado Libre, campings y topografía en un **`dataset_limpio.csv`** auditado, sin datos personales (PII) y listo para alimentar tanto el dashboard (**Actor 2: `campar-eda-actor`**) como el modelo de valuación ML (**Actor 3: `campar-ml-actor`**).

---

## ¿Qué hace este Actor?

1. **Ingesta flexible (Regla R1/R4 Apify):** acepta una única URL de Google Sheets / Excel consolidado (`raw_workbook_url`), URLs individuales de Google Drive/HTTP (`ml_csv_url`, `campings_csv_url`, `places_csv_url`, `topo_csv_url`, `rules_json_url`), lectura directa desde un **Apify Key-Value Store** (`kv_store_id`), carga Base64 inline (`raw_workbook_b64`) o `fallback_data/` embebido para pruebas sin red.
2. **Normalización monetaria y de superficie:** convierte publicaciones en `ARS` a `USD` usando `tipo_cambio_ars_usd` de `config/business_rules.json` (o `tipo_cambio_ars_usd_override`), rescata superficies mediante regex segura ignorando distancias (ej. *"a 300 m del río"*), y recalcula `precio_m2_usd`.
3. **Filtrado estadístico y deduplicación:** aplica filtros de rango válido y detección de outliers por **IQR**, elimina duplicados y remueve columnas PII (`telefono_en_descripcion`, `vendedor_nombre`) conforme a la Ley 25.326.
4. **JOIN espacial Haversine y reglas de negocio:** cruza cada lote contra las 16 localidades topográficas (`pendiente_media_grados`, `ndvi_sombra_verano`, `distancia_rio_m`, `riesgo_ambiental`), calcula competencia (`campings_5km`, `nps_proxy_zona`), `descuento_vs_mediana_pct` y marca oportunidades Producto 1 (`es_oportunidad_p1`, `es_oportunidad_segmento`).

---

## Input (Parámetros de entrada)

Todos los campos son opcionales según [`.actor/input_schema.json`](./.actor/input_schema.json). Si se omiten todos, el Actor utiliza los datos reales incluidos en `fallback_data/`.

| Campo | Tipo | Requerido | Default | Descripción |
| :--- | :--- | :---: | :--- | :--- |
| `raw_workbook_url` | `string` | No | `""` | Link de Google Sheets/Drive a un único libro Excel con pestañas `ml_terrenos`, `campings`, `places`, `topografia` y `business_rules`. |
| `ml_csv_url` | `string` | No | `""` | Link de Drive, HTTP(S) o ruta local de `mercadolibre_terrenos_calamuchita_punilla_raw.csv`. |
| `campings_csv_url` | `string` | No | `""` | Link de Drive, HTTP(S) o ruta local de `campings_zona_real_raw.csv`. |
| `places_csv_url` | `string` | No | `""` | Link de Drive, HTTP(S) o ruta local de `google_maps_campings_places_raw.csv`. |
| `topo_csv_url` | `string` | No | `""` | Link de Drive, HTTP(S) o ruta local de `aux_topografia_cordoba.csv`. |
| `rules_json_url` | `string` | No | `""` | Link de Drive, HTTP(S) o ruta local con `config/business_rules.json`. |
| `tipo_cambio_ars_usd_override` | `number` | No | `0` | Si es `> 0`, sobrescribe temporalmente `tipo_cambio_ars_usd` de `business_rules.json`. |
| `kv_store_id` | `string` | No | `""` | ID de Apify Key-Value Store origen para leer insumos vía SDK sin HTTP externo. |
| `raw_workbook_kv_key` | `string` | No | `""` | Clave dentro del Key-Value Store que contiene el Excel consolidado. |
| `raw_workbook_b64` | `string` | No | `""` | Libro Excel RAW codificado en Base64 directamente en `Actor.get_input()`. |

### Ejemplo de Input JSON

```json
{
  "raw_workbook_url": "https://drive.google.com/file/d/<FILE_ID>/view?usp=sharing",
  "tipo_cambio_ars_usd_override": 1280
}
```

O usando un Key-Value Store previo de Apify:

```json
{
  "kv_store_id": "<KV_STORE_ID>",
  "raw_workbook_kv_key": "dataset_raw_consolidado.xlsx",
  "tipo_cambio_ars_usd_override": 0
}
```

---

## Output (Salidas: Dataset + Key-Value Store)

Definido en [`.actor/output_schema.json`](./.actor/output_schema.json) y [`.actor/dataset_schema.json`](./.actor/dataset_schema.json):

| Artefacto | Almacenamiento | Descripción |
| :--- | :--- | :--- |
| `dataset_items` (`items`) | **Apify Dataset** | Filas limpias enriquecidas (`894` registros sobre el dataset real de Córdoba). |
| `dataset_limpio.csv` | **Key-Value Store** | CSV limpio en UTF-8 listo para descargar o pasar a `campar-eda-actor` / `campar-ml-actor`. |
| `etl_funnel.json` | **Key-Value Store** | Métricas de embudo de limpieza, hash SHA-256 de auditoría y `dataset_limpio_public_url` firmada. |

### Campos principales de cada registro (`dataset_limpio.csv` / Dataset)

`id_registro`, `valle_corredor`, `barrio_localidad`, `fecha_extraccion`, `precio_usd`, `superficie_m2`, `precio_m2_usd`, `banda_superficie`, `score_servicios`, `pendiente_media_grados`, `ndvi_sombra_verano`, `distancia_rio_m`, `riesgo_ambiental`, `campings_5km`, `nps_proxy_zona`, `descuento_vs_mediana_pct`, `es_oportunidad_p1`, `es_oportunidad_segmento`, `coordenadas_gmaps`.

### Ejemplo de salida (`etl_funnel.json`)

```json
{
  "raw_ml_rows": 1200,
  "clean_rows": 894,
  "oportunidades_p1": 244,
  "dataset_limpio_sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "dataset_limpio_public_url": "https://api.apify.com/v2/key-value-stores/<STORE_ID>/records/dataset_limpio.csv?signature=..."
}
```

---

## Costos y Consumo en Apify

`campar-etl-actor` ejecuta procesamiento tabular y espacial **100% en CPU**, sin GPU ni llamadas a APIs pagas de LLMs. En Apify se factura por **Compute Units (CU)** (`1 CU = 1 GB RAM × 1 hora`, tarifa de referencia `~$0.30 USD/CU` en plan Starter; el plan gratuito incluye **`$5 USD/mes`**).

| Concepto | Valor medido / estimado |
| :--- | :--- |
| **Memoria recomendada** | `512 MB – 1 GB` (`1 vCPU`, sin GPU) |
| **Duración por corrida** (`1.200` filas crudas → `894` limpias) | `~10 s` en Apify Cloud (incluyendo *cold-start*) |
| **Consumo por corrida** | **`~0.0028 CU`** |
| **Costo estimado por corrida** | **`~USD 0.0008`** |
| **Costo estimado por 1.000 registros** | **`< USD 0.001`** |
| **Pipeline unificado (ETL + EDA + ML)** | `~0.0085 CU` ≈ **`USD 0.0025`** por ejecución completa |

---

## Cómo ejecutarlo

* **Desde Apify Console:** buscá `campar-etl-actor`, dejá vacío el Input para probar con `fallback_data` o pegá tu `raw_workbook_url`, y presioná **Start**.
* **Desde Apify CLI:**
  ```bash
  cd actors/apify_etl
  apify push   # publicar en tu cuenta de Apify
  apify run    # ejecutar localmente
  ```
* **Desde API REST / n8n:**
  ```bash
  curl -X POST "https://api.apify.com/v2/acts/<TU_USUARIO>~campar-etl-actor/run-sync?token=<APIFY_TOKEN>&outputRecordKey=dataset_limpio.csv" \
    -H "Content-Type: application/json" \
    -d '{"raw_workbook_url": "https://drive.google.com/file/d/<FILE_ID>/view"}'
  ```

### Ecosistema CampAR
1. **`campar-georadar-actor`** ([`terrascout_actor/`](../../terrascout_actor/README.md)): Extracción cruda y NLP de servicios/quejas.
2. **`campar-etl-actor`** (`actors/apify_etl/`): Limpieza, normalización USD/m², IQR y JOIN espacial Haversine.
3. **`campar-eda-actor`** ([`actors/apify_eda/`](../apify_eda/README.md)): Estadísticas, correlaciones y tablas para Looker Studio.
4. **`campar-ml-actor`** ([`actors/apify_ml/`](../apify_ml/README.md)): Inferencia hedónica ML y alertas de arbitraje.
