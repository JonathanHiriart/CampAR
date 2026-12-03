# CampAR — GeoRadar Inmobiliario & NLP Turístico (`campar-georadar-actor`)

Actor público del ecosistema **CampAR** para extracción de oferta inmobiliaria real de terrenos/lotes en las **Sierras de Córdoba (Valles de Calamuchita y Punilla)**, relevamiento geoespacial de campings existentes y procesamiento **NLP (`TF-IDF + KMeans` + `RapidFuzz`)** sobre descripciones y reseñas turísticas.

> **Política Zero Dummy Data:** trabaja exclusivamente sobre fuentes públicas reales (**Mercado Libre Inmuebles**, **OpenStreetMap Overpass**, **SoloCampings Córdoba** y, opcionalmente, **Google Maps Places**). No genera ni inventa registros sintéticos.

---

## ¿Qué hace este Actor?

1. **Scraping de terrenos en Mercado Libre (`ml_scraper.py`):** recorre publicaciones paginadas en Calamuchita y Punilla (decodificando estado embebido `_n.ctx.r` y `schema.org` JSON-LD) y enriquece cada ficha para extraer precio, moneda, superficie, coordenadas GPS, descripción, tipo de aviso y URLs permanentes.
2. **Mapa físico de campings (`camping_scraper.py`):** consulta **OpenStreetMap Overpass** (`tourism=camp_site|caravan_site`) y el directorio **SoloCampings Córdoba**, deduplica por proximidad y asigna la localidad más cercana mediante distancia **Haversine** contra las 16 localidades de referencia.
3. **Reseñas y competencia en Google Maps (opcional):** si se provee `APIFY_TOKEN`, invoca de forma asincrónica el actor oficial `compass/crawler-google-places` dentro del bounding box de Sierras de Córdoba para capturar ratings (`1★–5★`), `nps_proxy` y reseñas en español.
4. **Motor NLP y Fuzzy Matching (`nlp_analysis.py` + `main.py`):**
   * Detecta servicios e infraestructura clave (`agua`, `luz`, `escritura`, `arboleda`, `asfalto`, `rio`, etc.) con `RapidFuzz` (`SentenceIndex`), calculando `score_servicios` y `servicios_detectados`.
   * Agrupa tópicos principales y quejas turísticas (`1★–3★`) con `TF-IDF + KMeans` (selección automática de clusters por `silhouette_score`) y los publica en el Key-Value Store (`topics_res.json`).

---

## Input (Parámetros de entrada)

Todos los campos siguen el contrato de [`.actor/input_schema.json`](./.actor/input_schema.json). El único campo requerido es `url` (que ya cuenta con un valor por defecto válido).

| Campo | Tipo | Requerido | Default | Descripción |
| :--- | :--- | :---: | :--- | :--- |
| `url` | `string` | Sí | `"https://inmuebles.mercadolibre.com.ar/terrenos-lotes/cordoba/"` | URL base alternativa de búsqueda en Mercado Libre Inmuebles Córdoba. |
| `calamuchita_url` | `string` | No | `"https://inmuebles.mercadolibre.com.ar/terrenos-lotes/cordoba/calamuchita/"` | URL base de búsqueda de terrenos en Valle de Calamuchita. |
| `punilla_url` | `string` | No | `"https://inmuebles.mercadolibre.com.ar/terrenos-lotes/cordoba/punilla/"` | URL base de búsqueda de terrenos en Valle de Punilla. |
| `corredores` | `array<string>` | No | `["Valle de Calamuchita", "Valle de Punilla"]` | Valles / corredores geográficos objetivo. |
| `max_items_per_valley` | `integer` | No | `800` | Máximo de publicaciones reales a extraer por valle. |
| `max_pages_per_valley` | `integer` | No | `20` | Máximo de páginas a recorrer por valle (`48` ítems/página). |
| `apify_token_env` | `string` | No | `"APIFY_TOKEN"` | Nombre de la variable de entorno con el token de Apify para el crawler auxiliar de Google Maps. |
| `gmaps_search_queries` | `array<string>` | No | `["campings en Calamuchita Córdoba", "campings en Punilla Córdoba"]` | Consultas para extracción de campings y reseñas en Google Maps. |
| `tipo_cambio_ars_usd` | `number` | No | `1280.0` | Tipo de cambio ARS/USD de referencia. |
| `pendiente_maxima_grados` | `number` | No | `12.0` | Umbral máximo de pendiente apta (°) para aptitud constructiva. |
| `words` | `array<string>` | No | `["agua", "luz", "escritura", "arboleda", "asfalto", "rio"]` | Palabras clave de servicios e infraestructura para matching difuso. |
| `threshold` | `integer` | No | `85` | Puntaje mínimo (`0–100`) para considerar una coincidencia difusa en `RapidFuzz`. |
| `scorer` | `string` | No | `"ratio"` | Función de similitud (`ratio`, `partial_ratio`, `token_sort_ratio`, `token_set_ratio`, `WRatio`). |
| `top_topics` | `integer` | No | `3` | Cantidad de tópicos principales (`1–20`) a reportar en el resumen NLP. |
| `n_clusters` | `integer` | No | `0` | Cantidad de clusters KMeans (`0` = selección automática por `silhouette_score`, máx. `50`). |
| `n_terms` | `integer` | No | `5` | Términos TF-IDF característicos por centroide (`1–20`). |
| `n_examples` | `integer` | No | `3` | Oraciones de ejemplo más representativas por cluster (`0–20`). |
| `stop_words` | `string` | No | `"spanish"` | Diccionario de stopwords (`spanish`, `english`, `none`). |
| `extra_stop_words` | `array<string>` | No | `["camping", "lugar", "cordoba", ...]` | Palabras adicionales a ignorar en reseñas y textos. |

### Ejemplo de Input JSON

```json
{
  "url": "https://inmuebles.mercadolibre.com.ar/terrenos-lotes/cordoba/",
  "calamuchita_url": "https://inmuebles.mercadolibre.com.ar/terrenos-lotes/cordoba/calamuchita/",
  "punilla_url": "https://inmuebles.mercadolibre.com.ar/terrenos-lotes/cordoba/punilla/",
  "corredores": ["Valle de Calamuchita", "Valle de Punilla"],
  "max_items_per_valley": 200,
  "max_pages_per_valley": 5,
  "words": ["agua", "luz", "escritura", "arboleda", "asfalto", "rio"],
  "threshold": 85,
  "scorer": "ratio",
  "top_topics": 3,
  "n_clusters": 0,
  "stop_words": "spanish"
}
```

---

## Output (Salidas: Dataset + Key-Value Store)

El Actor publica los resultados según [`.actor/output_schema.json`](./.actor/output_schema.json) y [`.actor/dataset_schema.json`](./.actor/dataset_schema.json):

| Artefacto | Almacenamiento | Descripción |
| :--- | :--- | :--- |
| `results` (`items`) | **Apify Dataset** | Listado de publicaciones extraídas y enriquecidas con `score_servicios` y `servicios_detectados`. |
| `topics_res.json` | **Key-Value Store** | Tópicos principales descubiertos por `TF-IDF + KMeans`, términos característicos y oraciones ejemplo. |

### Esquema de cada ítem del Dataset

* `id_publicacion` (`string`): identificador único en Mercado Libre (ej. `MLA1473773319`).
* `fecha_extraccion` (`string`): fecha ISO `YYYY-MM-DD`.
* `valle_corredor` (`string`): `Valle de Calamuchita` o `Valle de Punilla`.
* `localidad_raw` (`string`), `titulo_publicacion` (`string`), `moneda_raw` (`string`), `precio_raw` (`number`).
* `superficie_raw_texto` (`string`), `superficie_m2_extraida` (`number`).
* `vendedor_nombre` (`string`), `es_tienda_oficial` (`boolean`), `tipo_aviso` (`string`).
* `url_publicacion` (`string`), `url_busqueda` (`string`), `fuente_extraccion` (`string`).
* `score_servicios` (`integer`) y `servicios_detectados` (`array<string>`).

### Ejemplo de ítem de salida (Dataset)

```json
{
  "id_publicacion": "MLA1473773319",
  "fecha_extraccion": "2026-04-15",
  "valle_corredor": "Valle de Calamuchita",
  "localidad_raw": "Villa General Belgrano, Calamuchita, Córdoba",
  "titulo_publicacion": "Lote 1200 m2 con escritura y servicios en Villa General Belgrano",
  "moneda_raw": "USD",
  "precio_raw": 28500,
  "superficie_raw_texto": "1.200 m² totales",
  "superficie_m2_extraida": 1200,
  "vendedor_nombre": "Inmobiliaria Serrana",
  "es_tienda_oficial": false,
  "tipo_aviso": "CLASICO",
  "url_publicacion": "https://terreno.mercadolibre.com.ar/MLA-1473773319",
  "url_busqueda": "https://inmuebles.mercadolibre.com.ar/terrenos-lotes/cordoba/calamuchita/",
  "fuente_extraccion": "MercadoLibre Córdoba",
  "score_servicios": 3,
  "servicios_detectados": ["agua", "luz", "escritura"]
}
```

---

## Costos y Consumo en Apify

En Apify, los actores propios se cobran bajo el modelo **Pay-per-usage** por **Compute Units (CU)**, donde **`1 CU = 1 GB RAM × 1 hora`** (tarifa de referencia `~$0.30 USD/CU` en el plan Starter; el plan gratuito de Apify incluye **`$5 USD/mes`** sin costo). No utiliza GPU ni LLMs externos.

| Modo de ejecución | Memoria recomendada | Duración típica | Consumo estimado (CU) | Costo aprox. (USD) |
| :--- | :--- | :--- | :--- | :--- |
| **MercadoLibre + OSM + SoloCampings + NLP** (hasta ~1.200 avisos) | `512 MB – 1 GB` | `1 – 3 min` | `~0.017 – 0.05 CU` | **`USD 0.005 – 0.015`** por corrida |
| **Recálculo rápido NLP (`--nlp-only` local)** | `512 MB` | `< 10 s` | `< 0.002 CU` | **`< USD 0.001`** por corrida |
| **Fase opcional Google Maps (`compass/crawler-google-places`)** | Externo (Store) | Según cantidad de lugares/reseñas | Variable (actor de pago del Store) | Depende del plan/cuota del actor externo de Google Maps |

> **Nota sobre Google Maps:** si ejecutás extracción masiva de lugares/reseñas de Google Maps con `compass/crawler-google-places`, ese actor externo factura según las tarifas de Apify Store por lugar/reseña extraída. Si no configurás `APIFY_TOKEN` o ejecutás solo el scraper inmobiliario + OSM/SoloCampings + NLP, el costo se limita únicamente al cómputo de `campar-georadar-actor` (`~USD 0.005 – 0.015` por corrida).

---

## Cómo ejecutarlo

* **Desde Apify Console:** buscá `campar-georadar-actor`, completá los parámetros en la pestaña **Input** y hacé clic en **Start**.
* **Desde Apify CLI:**
  ```bash
  cd terrascout_actor
  apify push   # publicar en tu cuenta de Apify
  apify run    # probar localmente
  ```
* **Desde la API REST de Apify:**
  ```bash
  curl -X POST "https://api.apify.com/v2/acts/<TU_USUARIO>~campar-georadar-actor/runs?token=<APIFY_TOKEN>" \
    -H "Content-Type: application/json" \
    -d '{"max_items_per_valley": 200, "max_pages_per_valley": 5}'
  ```
* **Orquestación CLI completa en el repo:** ver [`src/run_scraper_node.py`](../src/run_scraper_node.py) (`--max-items-per-valley`, `--gmaps-full`, `--gmaps-only`, `--nlp-only`).

### Ecosistema CampAR
1. **`campar-georadar-actor`** (`terrascout_actor/`): Extracción cruda y NLP de servicios/quejas.
2. **`campar-etl-actor`** ([`actors/apify_etl/`](../actors/apify_etl/README.md)): Limpieza, normalización USD/m², IQR y JOIN espacial Haversine.
3. **`campar-eda-actor`** ([`actors/apify_eda/`](../actors/apify_eda/README.md)): Estadísticas, correlaciones y tablas para Looker Studio.
4. **`campar-ml-actor`** ([`actors/apify_ml/`](../actors/apify_ml/README.md)): Inferencia hedónica ML y alertas de arbitraje.
