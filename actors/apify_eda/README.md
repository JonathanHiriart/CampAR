# CampAR — Actor 2: APIFY EDA (`campar-eda-actor`)

Actor público del ecosistema **CampAR** para **Análisis Exploratorio de Datos (EDA)** y generación automática de archivos de Business Intelligence listos para **Looker Studio** y **Google Sheets** (Producto 1). Consume el `dataset_limpio.csv` producido por `campar-etl-actor` junto con reseñas reales de Google Maps y tópicos NLP, y produce 3 CSVs temáticos, una tabla unificada y un libro Excel multi-hoja.

---

## ¿Qué hace este Actor?

1. **Ingesta desacoplada vía SDK o HTTP:** lee `dataset_limpio.csv` desde un Dataset de Apify (`dataset_id`), Key-Value Store (`kv_store_id` + `dataset_limpio_kv_key`), registros JSON inline (`records`), URL pública (`dataset_limpio_url`) o `fallback_data/` local.
2. **Agregación territorial y de riesgo (`csv_1` / `hoja1`):** consolida métricas por cada una de las 16 localidades de Calamuchita y Punilla (`cantidad_lotes`, `precio_m2_mediano_usd`, `pendiente_media_grados`, `ndvi_sombra_verano`, `riesgo_ambiental`, `campings_5km_mediana`, `nps_proxy_zona_mediana`, `oportunidades_p1_count`, `coordenadas_gmaps`).
3. **Estadística y correlaciones (`csv_2` / `hoja2`):** calcula asimetría (`skew`), dispersión antes y después de `log(precio_m2_usd)`, cruces `Valle × Riesgo Ambiental` y correlaciones **Pearson, Spearman, Kendall e Información Mutua** contra `precio_m2_usd`.
4. **Oportunidades P1 y Voz del Turista (`csv_3` / `hoja3`):** rankea los lotes con mayor descuento respecto a la mediana zonal/segmento e integra la distribución de estrellas (`1★–5★`), tópicos de quejas de Google Maps y cobertura de infraestructura.
5. **Empaquetado unificado:** publica además `dashboard_consolidado.csv`, el archivo Excel `contenido_graficas_dashboard.xlsx` (`hoja1`, `hoja2`, `hoja3`) y `eda_summary.json` con hashes SHA-256 y URLs públicas firmadas.

---

## Input (Parámetros de entrada)

Todos los campos son opcionales según [`.actor/input_schema.json`](./.actor/input_schema.json). Si no se pasa ninguno, utiliza los archivos reales de `fallback_data/`.

| Campo | Tipo | Requerido | Default | Descripción |
| :--- | :--- | :---: | :--- | :--- |
| `dataset_limpio_url` | `string` | No | `""` | Link de Google Drive, URL del KV Store de `campar-etl-actor`, URL CSV/JSON o ruta local de `dataset_limpio.csv`. |
| `raw_workbook_url` | `string` | No | `""` | Link opcional de Google Sheets/Drive para leer pestañas `reviews`, `topicos_nlp` y `topografia`. |
| `reviews_csv_url` | `string` | No | `""` | Opcional: URL o ruta de `google_maps_campings_reviews_raw.csv` para la sección *Voz del Turista* en `csv_3`. |
| `topicos_json_url` | `string` | No | `""` | Opcional: URL o ruta de `topicos_nlp_real_raw.json` con tópicos de quejas y keywords. |
| `topo_csv_url` | `string` | No | `""` | Opcional: URL o ruta de `aux_topografia_cordoba.csv` con centroides GPS de las 16 localidades. |
| `top_oportunidades_limit` | `integer` | No | `250` | Cantidad máxima de lotes destacados por descuento incluidos en `csv_3` / `hoja3` (`0` = todos). |
| `kv_store_id` | `string` | No | `""` | ID de Key-Value Store origen para leer `dataset_limpio_kv_key` vía SDK sin HTTP externo. |
| `dataset_limpio_kv_key` | `string` | No | `""` | Clave dentro del Key-Value Store (ej. `dataset_limpio.csv`). |
| `dataset_id` | `string` | No | `""` | ID de Apify Dataset de entrada (ej. el dataset generado por `campar-etl-actor`). |
| `records` | `array` | No | `—` | Array JSON con registros limpios pasados directamente en `Actor.get_input()`. |

### Ejemplo de Input JSON

```json
{
  "dataset_limpio_url": "https://api.apify.com/v2/key-value-stores/<ETL_KV_STORE_ID>/records/dataset_limpio.csv?signature=...",
  "top_oportunidades_limit": 250
}
```

---

## Output (Salidas: Dataset + Key-Value Store)

Definido en [`.actor/output_schema.json`](./.actor/output_schema.json) y [`.actor/dataset_schema.json`](./.actor/dataset_schema.json):

| Artefacto | Almacenamiento | Descripción |
| :--- | :--- | :--- |
| `items` (`overview`) | **Apify Dataset** | Tabla consolidada (`dashboard_consolidado`) con columna discriminadora `tipo_tabla` (`lote`, `voz_turista_estrellas`, `topico_queja_gmaps`, `infraestructura_lote`, `eda_correlacion`). |
| `csv_1_localidades_y_riesgo.csv` | **Key-Value Store** | Mapa de 16 localidades, riesgo ambiental y métricas agregadas (`hoja1`). |
| `csv_2_correlaciones_y_distribuciones.csv` | **Key-Value Store** | Correlaciones Pearson/Spearman/Kendall/InfoMutua, asimetría y cruce Valle × Riesgo (`hoja2`). |
| `csv_3_oportunidades_y_voz_turista.csv` | **Key-Value Store** | Top oportunidades P1, estrellas Google Maps y tópicos NLP de quejas (`hoja3`). |
| `dashboard_consolidado.csv` | **Key-Value Store** | Tabla única lista para conectar a Google Sheets / Looker Studio con una sola fuente. |
| `contenido_graficas_dashboard.xlsx` | **Key-Value Store** | Libro Excel con las pestañas `hoja1`, `hoja2` y `hoja3`. |
| `eda_summary.json` | **Key-Value Store** | Resumen cuantitativo (`total_lotes_limpios`, `oportunidades_p1`, hashes SHA-256 y `public_urls`). |

### Ejemplo de salida (`eda_summary.json`)

```json
{
  "summary": {
    "total_lotes_limpios": 894,
    "oportunidades_p1": 244,
    "oportunidades_segmento": 198,
    "filas_csv1": 16,
    "filas_consolidado": 947
  },
  "public_urls": {
    "csv_1": "https://api.apify.com/v2/key-value-stores/.../csv_1_localidades_y_riesgo.csv?signature=...",
    "csv_2": "https://api.apify.com/v2/key-value-stores/.../csv_2_correlaciones_y_distribuciones.csv?signature=...",
    "csv_3": "https://api.apify.com/v2/key-value-stores/.../csv_3_oportunidades_y_voz_turista.csv?signature=...",
    "dashboard_consolidado": "https://api.apify.com/v2/key-value-stores/.../dashboard_consolidado.csv?signature=...",
    "xlsx": "https://api.apify.com/v2/key-value-stores/.../contenido_graficas_dashboard.xlsx?signature=..."
  }
}
```

---

## Costos y Consumo en Apify

`campar-eda-actor` realiza cálculos estadísticos y generación de CSV/XLSX **100% en CPU**, sin GPU ni llamadas a APIs externas de pago. En Apify se cobra por **Compute Units (CU)** (`1 CU = 1 GB RAM × 1 hora`, tarifa de referencia `~$0.30 USD/CU` en plan Starter; plan gratuito incluye **`$5 USD/mes`**).

| Concepto | Valor medido / estimado |
| :--- | :--- |
| **Memoria recomendada** | `512 MB – 1 GB` (`1 vCPU`, sin GPU) |
| **Duración por corrida** (`894` lotes limpios + `1.754` reseñas) | `~10 s` en Apify Cloud (incluyendo *cold-start*) |
| **Consumo por corrida** | **`~0.0028 CU`** |
| **Costo estimado por corrida** | **`~USD 0.0008`** |
| **Costo estimado por 1.000 registros** | **`< USD 0.001`** |
| **Pipeline unificado (ETL + EDA + ML)** | `~0.0085 CU` ≈ **`USD 0.0025`** por ejecución completa |

---

## Cómo ejecutarlo

* **Desde Apify Console:** buscá `campar-eda-actor`, pasá `dataset_limpio_url` (o dejalo vacío para usar `fallback_data`) y presioná **Start**.
* **Desde Apify CLI:**
  ```bash
  cd actors/apify_eda
  apify push   # publicar en tu cuenta de Apify
  apify run    # ejecutar localmente
  ```
* **Desde API REST / n8n:**
  ```bash
  curl -X POST "https://api.apify.com/v2/acts/<TU_USUARIO>~campar-eda-actor/run-sync-get-dataset-items?token=<APIFY_TOKEN>" \
    -H "Content-Type: application/json" \
    -d '{"dataset_limpio_url": "<URL_DATASET_LIMPIO>", "top_oportunidades_limit": 250}'
  ```

### Ecosistema CampAR
1. **`campar-georadar-actor`** ([`terrascout_actor/`](../../terrascout_actor/README.md)): Extracción cruda y NLP de servicios/quejas.
2. **`campar-etl-actor`** ([`actors/apify_etl/`](../apify_etl/README.md)): Limpieza, normalización USD/m², IQR y JOIN espacial Haversine.
3. **`campar-eda-actor`** (`actors/apify_eda/`): Estadísticas, correlaciones y tablas para Looker Studio.
4. **`campar-ml-actor`** ([`actors/apify_ml/`](../apify_ml/README.md)): Inferencia hedónica ML y alertas de arbitraje.
