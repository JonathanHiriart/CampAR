"""Tests unitarios e integración para los 2 Actores Apify de Producto 1 (ETL + EDA)."""

from __future__ import annotations

import json
import sys
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT))

from actors.apify_eda.my_actor.eda_core import (  # noqa: E402
    build_multisheet_xlsx_bytes,
    run_eda_pipeline,
)
from actors.apify_etl.my_actor.etl_core import (  # noqa: E402
    detect_tiene_escritura,
    extraer_superficie_segura,
    normalize_drive_url,
    run_etl_pipeline,
)
from src.run_producto1_pipeline import (  # noqa: E402
    build_raw_consolidated_xlsx,
    run_producto1_end_to_end,
)


class TestActorsEstructuraApify:
    def test_archivos_requeridos_etl_y_eda(self):
        expected_names = {
            "apify_etl": "campar-etl-actor",
            "apify_eda": "campar-eda-actor",
        }
        for actor_dir in (REPO_ROOT / "actors" / "apify_etl", REPO_ROOT / "actors" / "apify_eda"):
            assert (actor_dir / "Dockerfile").is_file()
            assert (actor_dir / "requirements.txt").is_file()
            assert (actor_dir / "README.md").is_file()
            assert (actor_dir / ".actor" / "actor.json").is_file()
            actor_meta = json.loads((actor_dir / ".actor" / "actor.json").read_text(encoding="utf-8"))
            assert actor_meta.get("name") == expected_names[actor_dir.name]
            assert (actor_dir / ".actor" / "input_schema.json").is_file()
            assert (actor_dir / ".actor" / "dataset_schema.json").is_file()
            assert (actor_dir / ".actor" / "output_schema.json").is_file()
            assert (actor_dir / "my_actor" / "main.py").is_file()
            assert (actor_dir / "my_actor" / "__main__.py").is_file()


class TestUtilidadesETL:
    def test_normalize_drive_url(self):
        url = "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view?usp=sharing"
        assert normalize_drive_url(url) == "https://drive.google.com/uc?export=download&confirm=t&id=1AbCdEfGhIjKlMnOpQrStUvWxYz"
        sheet_url = "https://docs.google.com/spreadsheets/d/1SheetIdXYZ123/edit?gid=4567#gid=4567"
        assert normalize_drive_url(sheet_url) == "https://docs.google.com/spreadsheets/d/1SheetIdXYZ123/export?format=csv&gid=4567"
        assert normalize_drive_url(sheet_url, output_format="xlsx") == "https://docs.google.com/spreadsheets/d/1SheetIdXYZ123/export?format=xlsx"
        assert normalize_drive_url("https://example.com/data.csv") == "https://example.com/data.csv"

    def test_extraer_superficie_ignora_distancias(self):
        assert extraer_superficie_segura("Lote a 300 metros del rio, 1200 m2 totales") == 1200.0
        assert extraer_superficie_segura("Fraccion de 1.5 ha en Calamuchita") == 15000.0

    def test_detect_tiene_escritura_filtra_disclaimers_y_negaciones(self):
        import pandas as pd

        s = pd.Series([
            "lote con escritura inmediata y agua corriente",
            "listo para escriturar hermoso terreno",
            "no interviene en la confeccion y o firma del boleto de compraventa y o escritura",
            "lote hermoso sin escritura por boleto de compraventa",
            "terreno con escritura en tramite",
        ])
        assert detect_tiene_escritura(s).tolist() == [1, 1, 0, 0, 0]


class TestPipelineProducto1EndToEnd:
    def test_libro_unico_raw_consolidado_etl_y_eda(self, tmp_path: Path):
        wb_path = build_raw_consolidated_xlsx(tmp_path / "dataset_raw_consolidado.xlsx")
        assert wb_path.is_file()
        wb_bytes = wb_path.read_bytes()

        df_clean, _ = run_etl_pipeline(sdk_workbook_bytes=wb_bytes)
        assert len(df_clean) == 894

        clean_csv = tmp_path / "clean.csv"
        df_clean.to_csv(clean_csv, index=False, encoding="utf-8")
        eda_res = run_eda_pipeline(
            sdk_texts={"dataset_limpio_csv": clean_csv.read_text(encoding="utf-8")},
            sdk_workbook_bytes=wb_bytes,
        )
        assert eda_res["summary"]["total_lotes_limpios"] == 894
        assert eda_res["summary"]["oportunidades_p1"] == 244

    def test_etl_y_eda_sobre_datos_reales(self, tmp_path: Path):
        res = run_producto1_end_to_end(processed_dir=tmp_path, top_oportunidades_limit=100)
        csv_limpio = Path(res["dataset_limpio_csv"])
        csv1 = Path(res["csv_1"])
        csv2 = Path(res["csv_2"])
        csv3 = Path(res["csv_3"])
        unico = Path(res["dashboard_consolidado"])
        xlsx = Path(res["xlsx"])

        assert csv_limpio.is_file()
        assert csv1.is_file()
        assert csv2.is_file()
        assert csv3.is_file()
        assert unico.is_file()
        assert xlsx.is_file()

        assert res["summary"]["total_lotes_limpios"] >= 700
        assert res["summary"]["oportunidades_p1"] > 0
        assert res["summary"]["filas_csv1"] == 16
        assert res["summary"]["oportunidades_segmento"] > 0
        assert res["summary"]["filas_consolidado"] > 900

        import pandas as pd
        df_clean = pd.read_csv(csv_limpio)
        df_csv1 = pd.read_csv(csv1)
        df_csv3 = pd.read_csv(csv3)
        df_unico = pd.read_csv(unico)
        df_topo = pd.read_csv(REPO_ROOT / "data" / "aux_topografia_cordoba.csv")

        assert "tipo_tabla" in df_unico.columns
        assert (df_unico["tipo_tabla"] == "lote").sum() == len(df_clean)
        assert {"voz_turista_estrellas", "topico_queja_gmaps", "infraestructura_lote", "eda_correlacion"}.issubset(
            set(df_unico["tipo_tabla"].unique())
        )
        assert "telefono_en_descripcion" not in df_unico.columns
        assert "vendedor_nombre" not in df_unico.columns

        # 1. Consistencia valle_corredor vs topografía y clave única en hoja1
        merged_v = df_clean[["barrio_localidad", "valle_corredor"]].merge(
            df_topo[["barrio_localidad", "valle_corredor"]],
            on="barrio_localidad",
            suffixes=("_clean", "_topo"),
        )
        assert (merged_v["valle_corredor_clean"] == merged_v["valle_corredor_topo"]).all()
        assert df_csv1["barrio_localidad"].is_unique

        # 2. Segmentación, fecha y ausencia de PII (Ley 25.326)
        for col in ("fecha_extraccion", "banda_superficie", "banda_orden", "riesgo_orden", "descuento_vs_segmento_pct", "es_oportunidad_segmento", "coordenadas_gmaps"):
            assert col in df_clean.columns
        assert "telefono_en_descripcion" not in df_clean.columns
        assert "vendedor_nombre" not in df_clean.columns
        assert "telefono_en_descripcion" not in df_csv3.columns

        # 3. Quejas sin tag <br> y métricas reales por lote en hoja3
        quejas = df_csv3[df_csv3["seccion"] == "topico_queja_gmaps"]["metrica_turismo_o_topico"].astype(str)
        assert not quejas.str.contains(r"\bbr\b", regex=True).any()
        assert (df_csv3["seccion"] == "infraestructura_lote").any()

        # Verificar que el .xlsx contiene hoja1, hoja2 y hoja3 válidas
        with zipfile.ZipFile(xlsx, "r") as zf:
            names = set(zf.namelist())
            assert "xl/workbook.xml" in names
            assert "xl/worksheets/sheet1.xml" in names
            assert "xl/worksheets/sheet2.xml" in names
            assert "xl/worksheets/sheet3.xml" in names
            wb_xml = ET.fromstring(zf.read("xl/workbook.xml"))
            ns = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
            sheet_names = [s.attrib["name"] for s in wb_xml.findall(".//m:sheet", ns)]
            assert sheet_names == ["hoja1", "hoja2", "hoja3"]

    def test_sin_np_random_en_actores(self):
        for p in (
            REPO_ROOT / "actors" / "apify_etl" / "my_actor" / "etl_core.py",
            REPO_ROOT / "actors" / "apify_eda" / "my_actor" / "eda_core.py",
        ):
            assert "np.random" not in p.read_text(encoding="utf-8")


class TestReglasDisenoApifyR1aR4:
    def test_main_py_puro_sin_logica_ni_loops_r4(self):
        import ast

        main_paths = (
            REPO_ROOT / "actors" / "apify_etl" / "my_actor" / "main.py",
            REPO_ROOT / "actors" / "apify_eda" / "my_actor" / "main.py",
            REPO_ROOT / "terrascout_actor" / "my_actor" / "main.py",
        )
        for mp in main_paths:
            src = mp.read_text(encoding="utf-8")
            tree = ast.parse(src)
            assert not any(isinstance(n, (ast.For, ast.While, ast.AsyncFor)) for n in ast.walk(tree)), (
                f"{mp} viola R4: contiene loops en main.py"
            )
            assert not any(isinstance(n, ast.ClassDef) for n in ast.walk(tree)), (
                f"{mp} viola R4: define clases en main.py"
            )
            for forbidden in ("urllib", "requests", "sklearn", "pandas"):
                assert forbidden not in src, f"{mp} importa/usa '{forbidden}' directamente en main.py"

    def test_flujo_sdk_en_memoria_etl_a_eda(self):
        from actors.apify_eda.my_actor.eda_core import execute_eda_actor
        from actors.apify_etl.my_actor.etl_core import execute_etl_actor

        etl_out = execute_etl_actor(
            inp={},
            sdk_texts={
                "ml_csv_text": (REPO_ROOT / "data" / "raw" / "mercadolibre_terrenos_calamuchita_punilla_raw.csv").read_text(encoding="utf-8"),
                "campings_csv_text": (REPO_ROOT / "data" / "raw" / "campings_zona_real_raw.csv").read_text(encoding="utf-8"),
                "places_csv_text": (REPO_ROOT / "data" / "raw" / "google_maps_campings_places_raw.csv").read_text(encoding="utf-8"),
                "topo_csv_text": (REPO_ROOT / "data" / "aux_topografia_cordoba.csv").read_text(encoding="utf-8"),
                "rules_json": (REPO_ROOT / "config" / "business_rules.json").read_text(encoding="utf-8"),
            },
        )
        assert etl_out["total_clean"] == 894
        assert len(etl_out["funnel_payload"]["dataset_limpio_sha256"]) == 64

        eda_out = execute_eda_actor(
            inp={"top_oportunidades_limit": 50},
            sdk_records=etl_out["dataset_rows"],
            sdk_texts={
                "topo_csv_text": (REPO_ROOT / "data" / "aux_topografia_cordoba.csv").read_text(encoding="utf-8"),
                "reviews_csv_text": (REPO_ROOT / "data" / "raw" / "google_maps_campings_reviews_raw.csv").read_text(encoding="utf-8"),
                "topicos_json": (REPO_ROOT / "data" / "raw" / "topicos_nlp_real_raw.json").read_text(encoding="utf-8"),
            },
        )
        assert eda_out["summary"]["total_lotes_limpios"] == 894
        assert len(eda_out["summary_payload"]["artifacts_sha256"]["dashboard_consolidado"]) == 64
