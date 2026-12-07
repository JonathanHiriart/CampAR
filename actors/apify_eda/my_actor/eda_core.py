"""Núcleo EDA puro en memoria para CampAR (Actor 2: APIFY EDA).

Consume `dataset_limpio` (+ reviews y tópicos NLP opcionales) vía SDK Apify y
genera en memoria las salidas listas para Dashboard (`Looker Studio` / `Google Sheets`):
- `csv_1_localidades_y_riesgo.csv` (`hoja1`)
- `csv_2_correlaciones_y_distribuciones.csv` (`hoja2`)
- `csv_3_oportunidades_y_voz_turista.csv` (`hoja3`)
- `contenido_graficas_dashboard.xlsx` (Excel consolidado con `hoja1`, `hoja2`, `hoja3`)
"""

from __future__ import annotations

import hashlib
import io
import json
import math
import re
import xml.etree.ElementTree as ET
import zipfile
from typing import Any
from xml.sax.saxutils import escape

import numpy as np
import pandas as pd
from scipy.stats import kendalltau
from sklearn.feature_selection import mutual_info_regression


def sha256_bytes(payload: bytes) -> str:
    """Calcula el hash SHA-256 hexadecimal de una salida o artefacto (Regla R3)."""
    return hashlib.sha256(payload).hexdigest()


def normalize_drive_url(url_or_path: str, output_format: str = "csv") -> str:
    """Convierte links compartidos de Google Drive o Sheets en URLs directas de descarga."""
    s = str(url_or_path or "").strip()
    m_sheet = re.search(r"docs\.google\.com/spreadsheets/d/([a-zA-Z0-9_-]+)", s)
    if m_sheet:
        base = f"https://docs.google.com/spreadsheets/d/{m_sheet.group(1)}/export?format={output_format}"
        if output_format == "csv":
            m_gid = re.search(r"[?&#]gid=(\d+)", s)
            if m_gid:
                base += f"&gid={m_gid.group(1)}"
        return base
    m = re.search(r"drive\.google\.com/file/d/([a-zA-Z0-9_-]+)", s)
    if m:
        return f"https://drive.google.com/uc?export=download&confirm=t&id={m.group(1)}"
    m_open = re.search(r"drive\.google\.com/open\?id=([a-zA-Z0-9_-]+)", s)
    if m_open:
        return f"https://drive.google.com/uc?export=download&confirm=t&id={m_open.group(1)}"
    return s


def _col_idx(ref: str) -> int:
    """Convierte referencia de celda Excel (e.g. 'AB12') a índice 0-based."""
    letters = "".join(ch for ch in ref if ch.isalpha())
    idx = 0
    for ch in letters:
        idx = idx * 26 + (ord(ch.upper()) - 64)
    return max(idx - 1, 0)


def _extract_xml_text(el: ET.Element, ns_m: dict[str, str]) -> str:
    """Concatena los nodos `<t>` dentro de una celda o shared string OpenXML."""
    return "".join(t.text or "" for t in el.findall(".//m:t", ns_m))


def _read_shared_strings(zf: zipfile.ZipFile, ns_m: dict[str, str]) -> list[str]:
    """Lee la tabla `xl/sharedStrings.xml` en memoria."""
    if "xl/sharedStrings.xml" not in zf.namelist():
        return []
    ss_root = ET.fromstring(zf.read("xl/sharedStrings.xml"))
    return [_extract_xml_text(si, ns_m) for si in ss_root.findall("m:si", ns_m)]


def _read_workbook_rels(zf: zipfile.ZipFile) -> dict[str, str]:
    """Mapea `rId` -> ruta XML interna de cada pestaña en `workbook.xml.rels`."""
    rels_map: dict[str, str] = {}
    rels_root = ET.fromstring(zf.read("xl/_rels/workbook.xml.rels"))
    for rel in rels_root:
        rid = rel.attrib.get("Id", "")
        tgt = rel.attrib.get("Target", "").lstrip("/")
        rels_map[rid] = tgt if tgt.startswith("xl/") else f"xl/{tgt}"
    return rels_map


def _parse_xlsx_cell_value(c_el: ET.Element, shared: list[str], ns_m: dict[str, str]) -> Any:
    """Decodifica el valor tipado de una celda `<c>` OpenXML."""
    ctype = c_el.attrib.get("t", "")
    if ctype == "inlineStr":
        return _extract_xml_text(c_el, ns_m)
    v_el = c_el.find("m:v", ns_m)
    if ctype == "s":
        return shared[int(v_el.text)] if (v_el is not None and v_el.text) else ""
    if ctype in ("str", "e"):
        return v_el.text if v_el is not None else ""
    if ctype == "b":
        return bool(int(v_el.text)) if (v_el is not None and v_el.text) else False
    if v_el is not None and v_el.text is not None:
        try:
            f = float(v_el.text)
            return int(f) if f.is_integer() and "." not in v_el.text else f
        except ValueError:
            return v_el.text
    return None


def _parse_xlsx_row(r_el: ET.Element, shared: list[str], ns_m: dict[str, str]) -> list[Any]:
    """Convierte un elemento `<row>` en lista alineada por índice de columna."""
    row_vals: dict[int, Any] = {}
    max_cols = 0
    for c_el in r_el.findall("m:c", ns_m):
        c_i = _col_idx(c_el.attrib.get("r", "A1"))
        row_vals[c_i] = _parse_xlsx_cell_value(c_el, shared, ns_m)
        max_cols = max(max_cols, c_i + 1)
    if not row_vals:
        return []
    return [row_vals.get(i) for i in range(max_cols)]


def _rows_to_dataframe(rows_parsed: list[list[Any]]) -> pd.DataFrame:
    """Convierte filas crudas de OpenXML en DataFrame tabular."""
    if not rows_parsed:
        return pd.DataFrame()
    headers = [str(h) if h is not None else f"col_{i}" for i, h in enumerate(rows_parsed[0])]
    width = len(headers)
    body = [r[:width] + [None] * max(0, width - len(r)) for r in rows_parsed[1:]]
    return pd.DataFrame(body, columns=headers)


def _parse_xlsx_sheet_xml(ws_bytes: bytes, shared: list[str], ns_m: dict[str, str]) -> pd.DataFrame:
    """Parsea el XML de una hoja OpenXML completa en un DataFrame."""
    ws_root = ET.fromstring(ws_bytes)
    rows_parsed: list[list[Any]] = []
    for r_el in ws_root.findall(".//m:sheetData/m:row", ns_m):
        row = _parse_xlsx_row(r_el, shared, ns_m)
        if row:
            rows_parsed.append(row)
    return _rows_to_dataframe(rows_parsed)


def _read_xlsx_sheets_stdlib(raw_bytes: bytes) -> dict[str, pd.DataFrame]:
    """Lector OpenXML puro en memoria (fallback si openpyxl no está instalado)."""
    ns_m = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    ns_r = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"
    out: dict[str, pd.DataFrame] = {}

    with zipfile.ZipFile(io.BytesIO(raw_bytes), "r") as zf:
        shared = _read_shared_strings(zf, ns_m)
        rels_map = _read_workbook_rels(zf)
        wb_root = ET.fromstring(zf.read("xl/workbook.xml"))
        available = set(zf.namelist())
        for sh in wb_root.findall(".//m:sheet", ns_m):
            name = sh.attrib["name"]
            xml_path = rels_map.get(sh.attrib.get(ns_r, ""), "")
            if xml_path in available:
                out[name] = _parse_xlsx_sheet_xml(zf.read(xml_path), shared, ns_m)
    return out


def load_workbook_sheets(
    url_or_path: str = "",
    timeout: int = 90,
    raw_bytes_override: bytes | None = None,
) -> dict[str, pd.DataFrame]:
    """Carga pestañas de un libro `.xlsx` desde bytes recibidos vía SDK."""
    del timeout  # Reservado por compatibilidad de firma
    if raw_bytes_override is None:
        if str(url_or_path or "").strip():
            raise ValueError(
                "El Actor solo procesa workbooks entregados en memoria vía SDK (`raw_workbook_b64` / KV Store)."
            )
        return {}
    try:
        return pd.read_excel(io.BytesIO(raw_bytes_override), sheet_name=None, engine="openpyxl")
    except ImportError:
        return _read_xlsx_sheets_stdlib(raw_bytes_override)


def _topicos_from_dataframe(df_top: pd.DataFrame) -> dict[str, Any]:
    """Reconstruye `topics_quejas_gmaps` y `fuzzy_counts` desde la pestaña `topicos_nlp`."""
    quejas: list[dict[str, Any]] = []
    fuzzy: dict[str, dict[str, Any]] = {}
    for _, row in df_top.iterrows():
        sec = str(row.get("seccion", "")).strip()
        key = str(row.get("rank_o_clave", "")).strip()
        terms_raw = row.get("terms_json")
        if sec == "topic_queja":
            terms = json.loads(str(terms_raw)) if pd.notna(terms_raw) else []
            quejas.append({
                "rank": int(float(key)) if key else len(quejas) + 1,
                "size": int(float(row.get("size") or 0)),
                "share": float(row.get("share") or 0.0),
                "terms": terms,
            })
        elif sec == "fuzzy_count" and key:
            fuzzy[key] = json.loads(str(terms_raw)) if pd.notna(terms_raw) else {"count": int(float(row.get("size") or 0))}
    return {"topics_quejas_gmaps": {"items": quejas}, "fuzzy_counts": fuzzy}


def _col_letter(col_idx: int) -> str:
    """Convierte índice 1-based a letra de columna Excel (1->A, 27->AA)."""
    res = ""
    n = col_idx
    while n > 0:
        n, rem = divmod(n - 1, 26)
        res = chr(65 + rem) + res
    return res


def _row_to_sheet_xml(r_idx: int, row_vals: list[Any]) -> str:
    """Serializa una fila del DataFrame en nodo `<row>` OpenXML."""
    cells: list[str] = []
    for c_idx, val in enumerate(row_vals, start=1):
        ref = f"{_col_letter(c_idx)}{r_idx}"
        if val is None or (isinstance(val, float) and math.isnan(val)):
            continue
        if r_idx > 1 and isinstance(val, (int, float, np.integer, np.floating)) and not isinstance(val, bool):
            num = float(val)
            if math.isfinite(num):
                cells.append(f'<c r="{ref}"><v>{num}</v></c>')
                continue
        txt = escape(str(val))
        cells.append(f'<c r="{ref}" t="inlineStr"><is><t>{txt}</t></is></c>')
    return f'<row r="{r_idx}">{"".join(cells)}</row>'


def _df_to_sheet_xml(df: pd.DataFrame) -> str:
    """Serializa un DataFrame a XML de hoja OpenXML válido."""
    headers = [str(c) for c in df.columns]
    all_rows = [headers] + df.values.tolist()
    rows_xml = [
        _row_to_sheet_xml(r_idx, row_vals)
        for r_idx, row_vals in enumerate(all_rows, start=1)
    ]
    return (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        f'<sheetData>{"".join(rows_xml)}</sheetData>'
        '</worksheet>'
    )


def build_multisheet_xlsx_bytes(sheets: dict[str, pd.DataFrame]) -> bytes:
    """Genera un archivo `.xlsx` multi-hoja 100% en memoria con OpenXML."""
    buf = io.BytesIO()
    sheet_names = list(sheets.keys())
    with zipfile.ZipFile(buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        overrides = "".join(
            f'<Override PartName="/xl/worksheets/sheet{i}.xml" '
            'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
            for i in range(1, len(sheet_names) + 1)
        )
        zf.writestr(
            "[Content_Types].xml",
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="xml" ContentType="application/xml"/>'
            '<Override PartName="/xl/workbook.xml" '
            'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
            f"{overrides}"
            "</Types>",
        )
        zf.writestr(
            "_rels/.rels",
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" '
            'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" '
            'Target="xl/workbook.xml"/>'
            "</Relationships>",
        )
        sheet_tags = "".join(
            f'<sheet name="{escape(name[:31])}" sheetId="{i}" r:id="rId{i}"/>'
            for i, name in enumerate(sheet_names, start=1)
        )
        zf.writestr(
            "xl/workbook.xml",
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            f"<sheets>{sheet_tags}</sheets>"
            "</workbook>",
        )
        wb_rels = "".join(
            f'<Relationship Id="rId{i}" '
            'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" '
            f'Target="worksheets/sheet{i}.xml"/>'
            for i in range(1, len(sheet_names) + 1)
        )
        zf.writestr(
            "xl/_rels/workbook.xml.rels",
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            f"{wb_rels}"
            "</Relationships>",
        )
        for i, name in enumerate(sheet_names, start=1):
            zf.writestr(f"xl/worksheets/sheet{i}.xml", _df_to_sheet_xml(sheets[name]))
    return buf.getvalue()


def _load_clean_dataframe(
    dataset_limpio_source: str = "",
    sdk_text: str | None = None,
    sdk_records: list[dict[str, Any]] | None = None,
) -> pd.DataFrame:
    """Carga el dataset limpio exclusivamente desde registros o texto recibido vía SDK."""
    del dataset_limpio_source
    if sdk_records is not None:
        return pd.DataFrame(sdk_records)
    if sdk_text is None:
        raise ValueError(
            "Falta `dataset_limpio_csv` o `records` en la entrada del SDK Apify."
        )
    stripped = sdk_text.lstrip()
    if stripped.startswith("[") or stripped.startswith("{"):
        parsed = json.loads(sdk_text)
        rows = parsed if isinstance(parsed, list) else parsed.get("items", [parsed])
        return pd.DataFrame(rows)
    return pd.read_csv(io.StringIO(sdk_text))


_UNIFIED_TEXT_COLS = (
    "id_registro", "fecha_extraccion", "valle_corredor", "barrio_localidad",
    "banda_superficie", "riesgo_ambiental", "titulo_publicacion",
    "coordenadas_gmaps", "url_publicacion", "url_google_maps",
)


def _empty_unified(tipo: str, lot_base_cols: list[str]) -> dict[str, Any]:
    """Inicializa una fila vacía con el esquema de `dashboard_consolidado`."""
    row_u: dict[str, Any] = {c: None for c in lot_base_cols}
    for txt_c in _UNIFIED_TEXT_COLS:
        row_u[txt_c] = ""
    row_u["es_oportunidad_p1"] = False
    row_u["es_oportunidad_segmento"] = False
    row_u["tipo_tabla"] = tipo
    row_u["metrica_nombre"] = ""
    row_u["metrica_cantidad"] = None
    row_u["metrica_porcentaje"] = None
    row_u["eda_pearson_m2"] = None
    row_u["eda_spearman_m2"] = None
    return row_u


def _lot_row_to_unified(
    lr: pd.Series,
    df_cols: set[str],
    lot_base_cols: list[str],
) -> dict[str, Any]:
    """Convierte una fila de lote en fila unificada sin bucles anidados."""
    r_u = _empty_unified("lote", lot_base_cols)
    for c in lot_base_cols:
        if c not in df_cols:
            continue
        v = lr.get(c)
        if pd.isna(v):
            v = "" if isinstance(r_u[c], str) else (False if isinstance(r_u[c], bool) else None)
        elif isinstance(v, (np.integer,)):
            v = int(v)
        elif isinstance(v, (np.floating,)):
            v = float(v)
        elif isinstance(v, (np.bool_, bool)):
            v = bool(v)
        r_u[c] = v
    return r_u


def run_eda_pipeline(
    dataset_limpio_source: str = "",
    reviews_csv_source: str = "",
    topicos_json_source: str = "",
    topo_csv_source: str = "",
    top_oportunidades_limit: int = 250,
    raw_workbook_source: str = "",
    sdk_texts: dict[str, str] | None = None,
    sdk_records: list[dict[str, Any]] | None = None,
    sdk_workbook_bytes: bytes | None = None,
) -> dict[str, Any]:
    """Ejecuta el EDA en memoria y construye `csv_1`, `csv_2`, `csv_3` y el `.xlsx` multi-hoja."""
    del reviews_csv_source, topicos_json_source, topo_csv_source
    texts = sdk_texts or {}
    wb_sheets = (
        load_workbook_sheets(raw_workbook_source, raw_bytes_override=sdk_workbook_bytes)
        if (sdk_workbook_bytes is not None or raw_workbook_source)
        else {}
    )
    df = _load_clean_dataframe(
        dataset_limpio_source,
        sdk_text=texts.get("dataset_limpio_csv"),
        sdk_records=sdk_records,
    )
    for col in [
        "precio_usd", "superficie_m2", "banda_orden", "precio_m2_usd", "score_servicios",
        "tiene_agua", "tiene_luz", "tiene_escritura", "tiene_arboleda", "tiene_rio",
        "tiene_servicios", "pendiente_media_grados", "ndvi_sombra_verano",
        "distancia_rio_m", "riesgo_orden", "campings_5km", "distancia_camping_min_km",
        "nps_proxy_zona", "precio_referencia_zona_m2", "descuento_vs_mediana_pct",
        "segmento_n", "precio_referencia_segmento_m2", "descuento_vs_segmento_pct",
        "lat_eff", "lon_eff",
    ]:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce")

    for bcol in ("es_oportunidad_p1", "es_oportunidad_segmento"):
        if bcol in df.columns:
            df[bcol] = df[bcol].astype(str).str.lower().isin(["true", "1", "yes"])
        else:
            df[bcol] = False
    if "riesgo_orden" not in df.columns and "riesgo_ambiental" in df.columns:
        df["riesgo_orden"] = df["riesgo_ambiental"].map({"BAJO": 1, "MEDIO": 2, "ALTO": 3}).fillna(9)

    topo_centroids: dict[str, tuple[float, float]] = {}
    if "topo_csv_text" in texts:
        df_topo = pd.read_csv(io.StringIO(texts["topo_csv_text"]))
    elif "topografia" in wb_sheets:
        df_topo = wb_sheets["topografia"]
    else:
        df_topo = None
    if df_topo is not None:
        for _, tr in df_topo.iterrows():
            topo_centroids[str(tr["barrio_localidad"])] = (
                float(tr["latitud_centroide"]),
                float(tr["longitud_centroide"]),
            )

    # ------------------------------------------------------------------
    # CSV 1 / hoja1: Mapa de Localidades, Riesgo Ambiental y Demanda
    # ------------------------------------------------------------------
    grp_cols = ["valle_corredor", "barrio_localidad", "riesgo_ambiental"]
    df_csv1 = (
        df.groupby(grp_cols, as_index=False)
        .agg(
            cantidad_lotes=("id_registro", "count"),
            riesgo_orden=("riesgo_orden", "min"),
            superficie_mediana_m2=("superficie_m2", "median"),
            precio_mediano_usd=("precio_usd", "median"),
            precio_m2_mediano_usd=("precio_m2_usd", "median"),
            precio_m2_promedio_usd=("precio_m2_usd", "mean"),
            score_servicios_promedio=("score_servicios", "mean"),
            pct_con_escritura=("tiene_escritura", "mean"),
            pendiente_media_grados=("pendiente_media_grados", "median"),
            ndvi_sombra_verano=("ndvi_sombra_verano", "median"),
            distancia_rio_m=("distancia_rio_m", "median"),
            campings_5km_mediana=("campings_5km", "median"),
            nps_proxy_zona_mediana=("nps_proxy_zona", "median"),
            oportunidades_p1_count=("es_oportunidad_p1", "sum"),
            oportunidades_segmento_count=("es_oportunidad_segmento", "sum"),
            lat_lote_med=("lat_eff", "median"),
            lon_lote_med=("lon_eff", "median"),
        )
        .sort_values(["precio_m2_mediano_usd", "cantidad_lotes"], ascending=[False, False])
        .reset_index(drop=True)
    )
    df_csv1["pct_con_escritura"] = (df_csv1["pct_con_escritura"] * 100.0).round(1)
    for c in [
        "superficie_mediana_m2", "precio_mediano_usd", "precio_m2_mediano_usd",
        "precio_m2_promedio_usd", "score_servicios_promedio", "pendiente_media_grados",
        "ndvi_sombra_verano", "distancia_rio_m", "campings_5km_mediana", "nps_proxy_zona_mediana",
    ]:
        df_csv1[c] = df_csv1[c].round(2)

    lats_c, lons_c, coords_str = [], [], []
    for _, row in df_csv1.iterrows():
        loc = str(row["barrio_localidad"])
        if loc in topo_centroids:
            la, lo = topo_centroids[loc]
        else:
            la = float(row["lat_lote_med"]) if pd.notna(row["lat_lote_med"]) else -31.8
            lo = float(row["lon_lote_med"]) if pd.notna(row["lon_lote_med"]) else -64.5
        lats_c.append(round(la, 6))
        lons_c.append(round(lo, 6))
        coords_str.append(f"{la:.6f},{lo:.6f}")

    df_csv1["latitud_centroide"] = lats_c
    df_csv1["longitud_centroide"] = lons_c
    df_csv1["coordenadas_gmaps"] = coords_str
    df_csv1 = df_csv1.drop(columns=["lat_lote_med", "lon_lote_med"])

    # ------------------------------------------------------------------
    # CSV 2 / hoja2: Correlaciones Reales + Distribuciones + Cruce Riesgo
    # ------------------------------------------------------------------
    corr_rows: list[dict[str, Any]] = []
    num_cols = [
        "superficie_m2", "score_servicios", "tiene_escritura", "tiene_arboleda",
        "pendiente_media_grados", "ndvi_sombra_verano", "distancia_rio_m",
        "campings_5km", "distancia_camping_min_km", "nps_proxy_zona",
    ]
    avail_num = [c for c in num_cols if c in df.columns]
    df_num = df[avail_num + ["precio_m2_usd", "precio_usd"]].dropna()

    if len(df_num) >= 5:
        X_mi = df_num[avail_num]
        y_m2 = df_num["precio_m2_usd"]
        y_tot = df_num["precio_usd"]
        mi_vals = mutual_info_regression(X_mi, y_m2, random_state=42)
        for col, mi_v in zip(avail_num, mi_vals):
            ken_stat = float(kendalltau(X_mi[col], y_m2).statistic)
            corr_rows.append({
                "bloque": "correlacion_features",
                "variable_o_grupo": col,
                "subgrupo": "vs precio_m2_usd",
                "pearson_m2": round(float(X_mi[col].corr(y_m2, method="pearson")), 4),
                "spearman_m2": round(float(X_mi[col].corr(y_m2, method="spearman")), 4),
                "kendall_m2": round(0.0 if math.isnan(ken_stat) else ken_stat, 4),
                "info_mutua_m2": round(float(mi_v), 4),
                "pearson_total_usd": round(float(X_mi[col].corr(y_tot, method="pearson")), 4),
                "n": int(len(df_num)),
                "media": None, "mediana": None, "std": None, "skew": None,
            })

    dist_targets = avail_num + ["precio_usd", "precio_m2_usd"]
    for col in dist_targets:
        s = df[col].dropna()
        if len(s) == 0:
            continue
        corr_rows.append({
            "bloque": "distribucion_asimetria",
            "variable_o_grupo": col,
            "subgrupo": "univariado",
            "pearson_m2": None, "spearman_m2": None, "kendall_m2": None,
            "info_mutua_m2": None, "pearson_total_usd": None,
            "n": int(len(s)),
            "media": round(float(s.mean()), 2),
            "mediana": round(float(s.median()), 2),
            "std": round(float(s.std()), 2),
            "skew": round(float(s.skew()), 3),
        })

    if (df["precio_m2_usd"] > 0).all():
        log_pm2 = np.log(df["precio_m2_usd"])
        corr_rows.append({
            "bloque": "distribucion_asimetria",
            "variable_o_grupo": "log_precio_m2_usd",
            "subgrupo": "transformacion_log",
            "pearson_m2": None, "spearman_m2": None, "kendall_m2": None,
            "info_mutua_m2": None, "pearson_total_usd": None,
            "n": int(len(log_pm2)),
            "media": round(float(log_pm2.mean()), 3),
            "mediana": round(float(log_pm2.median()), 3),
            "std": round(float(log_pm2.std()), 3),
            "skew": round(float(pd.Series(log_pm2).skew()), 3),
        })

    cruce_vr = (
        df.groupby(["valle_corredor", "riesgo_ambiental"], as_index=False)["precio_m2_usd"]
        .agg(n="count", mediana="median", media="mean", std="std")
    )
    for _, cr in cruce_vr.iterrows():
        corr_rows.append({
            "bloque": "cruce_valle_riesgo",
            "variable_o_grupo": str(cr["valle_corredor"]),
            "subgrupo": f"riesgo_{cr['riesgo_ambiental']}",
            "pearson_m2": None, "spearman_m2": None, "kendall_m2": None,
            "info_mutua_m2": None, "pearson_total_usd": None,
            "n": int(cr["n"]),
            "media": round(float(cr["media"]), 2),
            "mediana": round(float(cr["mediana"]), 2),
            "std": round(float(cr["std"]) if pd.notna(cr["std"]) else 0.0, 2),
            "skew": None,
        })

    df_csv2 = pd.DataFrame(corr_rows)

    # ------------------------------------------------------------------
    # CSV 3 / hoja3: Oportunidades Producto 1 + Voz del Turista y Quejas
    # ------------------------------------------------------------------
    opp_rows: list[dict[str, Any]] = []
    sort_cols = (
        ["es_oportunidad_segmento", "descuento_vs_segmento_pct"]
        if "descuento_vs_segmento_pct" in df.columns
        else ["es_oportunidad_p1", "descuento_vs_mediana_pct"]
    )
    df_sorted_lotes = df.sort_values(sort_cols, ascending=[False, False])
    if top_oportunidades_limit and top_oportunidades_limit > 0:
        df_sorted_lotes = df_sorted_lotes.head(int(top_oportunidades_limit))

    include_phone = "telefono_en_descripcion" in df.columns
    for _, lr in df_sorted_lotes.iterrows():
        row_opp: dict[str, Any] = {
            "seccion": "oportunidad_lote",
            "id_registro": lr.get("id_registro", ""),
            "fecha_extraccion": lr.get("fecha_extraccion", ""),
            "valle_corredor": lr.get("valle_corredor", ""),
            "barrio_localidad": lr.get("barrio_localidad", ""),
            "titulo_publicacion": lr.get("titulo_publicacion", ""),
            "precio_usd": lr.get("precio_usd"),
            "superficie_m2": lr.get("superficie_m2"),
            "banda_superficie": lr.get("banda_superficie", ""),
            "precio_m2_usd": lr.get("precio_m2_usd"),
            "precio_referencia_zona_m2": lr.get("precio_referencia_zona_m2"),
            "descuento_vs_mediana_pct": lr.get("descuento_vs_mediana_pct"),
            "es_oportunidad_p1": bool(lr.get("es_oportunidad_p1", False)),
            "precio_referencia_segmento_m2": lr.get("precio_referencia_segmento_m2"),
            "descuento_vs_segmento_pct": lr.get("descuento_vs_segmento_pct"),
            "es_oportunidad_segmento": bool(lr.get("es_oportunidad_segmento", False)),
            "pendiente_media_grados": lr.get("pendiente_media_grados"),
            "riesgo_ambiental": lr.get("riesgo_ambiental", ""),
            "score_servicios": lr.get("score_servicios"),
            "url_publicacion": lr.get("url_publicacion", ""),
            "url_google_maps": lr.get("url_google_maps", ""),
            "coordenadas_gmaps": lr.get("coordenadas_gmaps", ""),
            "metrica_turismo_o_topico": "",
            "cantidad_o_menciones": None,
            "porcentaje_o_share": None,
        }
        if include_phone:
            row_opp["telefono_en_descripcion"] = (
                lr.get("telefono_en_descripcion", "") if pd.notna(lr.get("telefono_en_descripcion")) else ""
            )
        opp_rows.append(row_opp)

    def _summary_row(
        seccion: str,
        id_reg: str,
        titulo: str,
        metrica: str,
        cantidad: int | None,
        share: float | None,
    ) -> dict[str, Any]:
        row_s: dict[str, Any] = {
            "seccion": seccion,
            "id_registro": id_reg,
            "fecha_extraccion": "",
            "valle_corredor": "Todos",
            "barrio_localidad": "Sierras de Córdoba",
            "titulo_publicacion": titulo,
            "precio_usd": None, "superficie_m2": None, "banda_superficie": "",
            "precio_m2_usd": None, "precio_referencia_zona_m2": None,
            "descuento_vs_mediana_pct": None, "es_oportunidad_p1": False,
            "precio_referencia_segmento_m2": None, "descuento_vs_segmento_pct": None,
            "es_oportunidad_segmento": False, "pendiente_media_grados": None,
            "riesgo_ambiental": "", "score_servicios": None,
            "url_publicacion": "", "url_google_maps": "", "coordenadas_gmaps": "",
            "metrica_turismo_o_topico": metrica,
            "cantidad_o_menciones": cantidad,
            "porcentaje_o_share": share,
        }
        if include_phone:
            row_s["telefono_en_descripcion"] = ""
        return row_s

    total_lotes = max(int(len(df)), 1)
    infra_cols = [
        ("tiene_agua", "Agua corriente / red"),
        ("tiene_luz", "Luz / energía eléctrica"),
        ("tiene_escritura", "Escritura (sin disclaimers/negaciones)"),
        ("tiene_arboleda", "Arboleda / sombra"),
        ("tiene_rio", "Río / arroyo cercano"),
        ("tiene_servicios", "Servicios básicos (>=2)"),
    ]
    for col_flag, label in infra_cols:
        if col_flag in df.columns:
            cnt_flag = int(df[col_flag].fillna(0).sum())
            opp_rows.append(_summary_row(
                "infraestructura_lote",
                f"INFRA-{col_flag}",
                label,
                label,
                cnt_flag,
                round(cnt_flag / total_lotes * 100.0, 2),
            ))

    if "reviews_csv_text" in texts:
        df_rev = pd.read_csv(io.StringIO(texts["reviews_csv_text"]))
    elif "reviews" in wb_sheets:
        df_rev = wb_sheets["reviews"]
    else:
        df_rev = None

    if df_rev is not None:
        total_rev = max(int(len(df_rev)), 1)
        star_counts = df_rev["estrellas_rating"].value_counts().sort_index()
        for star, cnt in star_counts.items():
            opp_rows.append(_summary_row(
                "voz_turista_estrellas",
                f"STAR-{star}",
                f"Reseñas Google Maps {star} estrellas",
                f"{star}_estrellas",
                int(cnt),
                round(int(cnt) / total_rev * 100.0, 2),
            ))

    if "topicos_json" in texts:
        top_data = json.loads(texts["topicos_json"])
    elif "topicos_nlp" in wb_sheets:
        top_data = _topicos_from_dataframe(wb_sheets["topicos_nlp"])
    else:
        top_data = None

    if top_data:
        quejas = (top_data.get("topics_quejas_gmaps") or {}).get("items", [])
        for q in quejas:
            opp_rows.append(_summary_row(
                "topico_queja_gmaps",
                f"QUEJA-{q.get('rank')}",
                ", ".join(q.get("terms", [])),
                f"Cluster #{q.get('rank')}: {', '.join(q.get('terms', []))}",
                int(q.get("size", 0)),
                round(float(q.get("share", 0.0)) * 100.0, 2),
            ))
        for kw, stats in (top_data.get("fuzzy_counts") or {}).items():
            opp_rows.append(_summary_row(
                "infraestructura_keyword",
                f"KW-{kw}",
                f"Mención difusa ML '{kw}'",
                str(kw),
                int(stats.get("count", 0)),
                None,
            ))

    df_csv3 = pd.DataFrame(opp_rows)

    # ------------------------------------------------------------------
    # Tabla única consolidada para Looker Studio / Google Sheets directo
    # ------------------------------------------------------------------
    lot_base_cols = [
        "id_registro", "fecha_extraccion", "valle_corredor", "barrio_localidad",
        "precio_usd", "superficie_m2", "banda_superficie", "banda_orden", "precio_m2_usd",
        "score_servicios", "tiene_agua", "tiene_luz", "tiene_escritura",
        "tiene_arboleda", "tiene_rio", "tiene_servicios", "pendiente_media_grados",
        "ndvi_sombra_verano", "distancia_rio_m", "riesgo_ambiental", "riesgo_orden",
        "campings_5km", "distancia_camping_min_km", "nps_proxy_zona",
        "precio_referencia_zona_m2", "descuento_vs_mediana_pct", "es_oportunidad_p1",
        "segmento_n", "precio_referencia_segmento_m2", "descuento_vs_segmento_pct",
        "es_oportunidad_segmento", "titulo_publicacion", "lat_eff", "lon_eff",
        "coordenadas_gmaps", "url_publicacion", "url_google_maps",
    ]
    extra_summary_cols = [
        "tipo_tabla", "metrica_nombre", "metrica_cantidad",
        "metrica_porcentaje", "eda_pearson_m2", "eda_spearman_m2",
    ]
    unified_rows: list[dict[str, Any]] = []
    df_cols = set(df.columns)
    for _, lr in df.iterrows():
        unified_rows.append(_lot_row_to_unified(lr, df_cols, lot_base_cols))

    summary_sections = {"voz_turista_estrellas", "topico_queja_gmaps", "infraestructura_lote"}
    for _, sr in df_csv3[df_csv3["seccion"].isin(summary_sections)].iterrows():
        r_u = _empty_unified(str(sr["seccion"]), lot_base_cols)
        r_u["id_registro"] = str(sr.get("id_registro") or "")
        r_u["valle_corredor"] = str(sr.get("valle_corredor") or "Todos")
        r_u["barrio_localidad"] = str(sr.get("barrio_localidad") or "Sierras de Córdoba")
        r_u["titulo_publicacion"] = str(sr.get("titulo_publicacion") or "")
        r_u["metrica_nombre"] = str(sr.get("metrica_turismo_o_topico") or "")
        r_u["metrica_cantidad"] = int(sr["cantidad_o_menciones"]) if pd.notna(sr.get("cantidad_o_menciones")) else None
        r_u["metrica_porcentaje"] = float(sr["porcentaje_o_share"]) if pd.notna(sr.get("porcentaje_o_share")) else None
        unified_rows.append(r_u)

    for _, er in df_csv2[df_csv2["bloque"] == "correlacion_features"].iterrows():
        var_name = str(er.get("variable_o_grupo") or "")
        r_u = _empty_unified("eda_correlacion", lot_base_cols)
        r_u["id_registro"] = f"EDA-{var_name}"
        r_u["valle_corredor"] = "Todos"
        r_u["barrio_localidad"] = "Sierras de Córdoba"
        r_u["titulo_publicacion"] = f"Correlación {var_name} vs precio_m2_usd"
        r_u["metrica_nombre"] = var_name
        r_u["metrica_cantidad"] = int(er["n"]) if pd.notna(er.get("n")) else None
        r_u["eda_pearson_m2"] = float(er["pearson_m2"]) if pd.notna(er.get("pearson_m2")) else None
        r_u["eda_spearman_m2"] = float(er["spearman_m2"]) if pd.notna(er.get("spearman_m2")) else None
        unified_rows.append(r_u)

    df_unico = pd.DataFrame(unified_rows, columns=extra_summary_cols[:1] + lot_base_cols + extra_summary_cols[1:])

    xlsx_bytes = build_multisheet_xlsx_bytes({
        "hoja1": df_csv1,
        "hoja2": df_csv2,
        "hoja3": df_csv3,
    })

    return {
        "csv_1_localidades_y_riesgo": df_csv1,
        "csv_2_correlaciones_y_distribuciones": df_csv2,
        "csv_3_oportunidades_y_voz_turista": df_csv3,
        "dashboard_consolidado": df_unico,
        "xlsx_bytes": xlsx_bytes,
        "summary": {
            "total_lotes_limpios": int(len(df)),
            "oportunidades_p1": int(df["es_oportunidad_p1"].sum()),
            "oportunidades_segmento": int(df["es_oportunidad_segmento"].sum()),
            "filas_csv1": int(len(df_csv1)),
            "filas_csv2": int(len(df_csv2)),
            "filas_csv3": int(len(df_csv3)),
            "filas_consolidado": int(len(df_unico)),
        },
    }


def execute_eda_actor(
    inp: dict[str, Any],
    sdk_texts: dict[str, str] | None = None,
    sdk_records: list[dict[str, Any]] | None = None,
    sdk_workbook_bytes: bytes | None = None,
) -> dict[str, Any]:
    """Ejecuta EDA y serializa CSVs, XLSX y JSON listos para persistir vía SDK en `main.py`."""
    res = run_eda_pipeline(
        dataset_limpio_source=str(inp.get("dataset_limpio_url") or ""),
        reviews_csv_source=str(inp.get("reviews_csv_url") or ""),
        topicos_json_source=str(inp.get("topicos_json_url") or ""),
        topo_csv_source=str(inp.get("topo_csv_url") or ""),
        top_oportunidades_limit=int(inp.get("top_oportunidades_limit") or 250),
        raw_workbook_source=str(inp.get("raw_workbook_url") or ""),
        sdk_texts=sdk_texts,
        sdk_records=sdk_records,
        sdk_workbook_bytes=sdk_workbook_bytes,
    )
    csv1_bytes = res["csv_1_localidades_y_riesgo"].to_csv(index=False).encode("utf-8")
    csv2_bytes = res["csv_2_correlaciones_y_distribuciones"].to_csv(index=False).encode("utf-8")
    csv3_bytes = res["csv_3_oportunidades_y_voz_turista"].to_csv(index=False).encode("utf-8")
    unico_bytes = res["dashboard_consolidado"].to_csv(index=False).encode("utf-8")
    xlsx_bytes = res["xlsx_bytes"]

    summary_payload = dict(res["summary"])
    summary_payload["artifacts_sha256"] = {
        "csv_1": sha256_bytes(csv1_bytes),
        "csv_2": sha256_bytes(csv2_bytes),
        "csv_3": sha256_bytes(csv3_bytes),
        "dashboard_consolidado": sha256_bytes(unico_bytes),
        "xlsx": sha256_bytes(xlsx_bytes),
    }
    return {
        "csv1_bytes": csv1_bytes,
        "csv2_bytes": csv2_bytes,
        "csv3_bytes": csv3_bytes,
        "unico_bytes": unico_bytes,
        "xlsx_bytes": xlsx_bytes,
        "summary": res["summary"],
        "summary_payload": summary_payload,
        "dataset_rows": json.loads(res["dashboard_consolidado"].to_json(orient="records")),
    }
