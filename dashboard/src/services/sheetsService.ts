import Papa from 'papaparse';
import type {
  CorrelacionEda,
  DatosDataset,
  FlagRevision,
  Lote,
  MetricaResumen,
  OportunidadML,
  RiesgoAmbiental,
} from '../types/campar';
import {
  parseBool,
  parseCoords,
  parseNumber,
  sanitizeExternalUrl,
  sanitizeTopicLabel,
} from '../utils/parse';

export const SPREADSHEET_ID = '1BNlgTgqtFIZQzcURtSuhogBMGLJ760-801peRsZrGvI';

const BASE_GVIZ_URL = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?tqx=out:csv`;

export const OPORTUNIDADES_CSV_URL = `${BASE_GVIZ_URL}&sheet=Oportunidades_ML`;
export const DATOS_CSV_URL = `${BASE_GVIZ_URL}&sheet=Datos`;

export function getOportunidadesCsvUrl(bustCache = false): string {
  return bustCache ? `${OPORTUNIDADES_CSV_URL}&_t=${Date.now()}` : OPORTUNIDADES_CSV_URL;
}

export function getDatosCsvUrl(bustCache = false): string {
  return bustCache ? `${DATOS_CSV_URL}&_t=${Date.now()}` : DATOS_CSV_URL;
}

function normalizeRiesgo(raw: string | undefined): {
  riesgo: RiesgoAmbiental;
  orden: number;
} {
  const upper = (raw ?? '').trim().toUpperCase();
  if (upper === 'BAJO') return { riesgo: 'BAJO', orden: 1 };
  if (upper === 'ALTO') return { riesgo: 'ALTO', orden: 3 };
  return { riesgo: 'MEDIO', orden: 2 };
}

function normalizeFlagRevision(raw: string | undefined): FlagRevision {
  return (raw ?? '').trim().toUpperCase() === 'OK' ? 'OK' : 'REVISAR';
}

function mapRowToLote(row: Record<string, string>): Lote | null {
  const id = (row.id_registro ?? '').trim();
  const precioUsd = parseNumber(row.precio_usd);
  const superficieM2 = parseNumber(row.superficie_m2);
  const precioM2Usd = parseNumber(row.precio_m2_usd);

  if (!id || precioUsd === null || superficieM2 === null || precioM2Usd === null) {
    return null;
  }

  const coords = parseCoords(row.lat_eff, row.lon_eff, row.coordenadas_gmaps);
  const { riesgo, orden: defaultRiesgoOrden } = normalizeRiesgo(row.riesgo_ambiental);

  // Only allow-listed non-PII fields are mapped (Ley 25.326).
  return {
    id_registro: id,
    fecha_extraccion: (row.fecha_extraccion ?? '').trim(),
    valle_corredor: (row.valle_corredor ?? '').trim(),
    barrio_localidad: (row.barrio_localidad ?? '').trim(),
    precio_usd: precioUsd,
    superficie_m2: superficieM2,
    banda_superficie: (row.banda_superficie ?? '').trim(),
    banda_orden: parseNumber(row.banda_orden) ?? 0,
    precio_m2_usd: precioM2Usd,
    score_servicios: parseNumber(row.score_servicios) ?? 0,
    tiene_agua: parseBool(row.tiene_agua),
    tiene_luz: parseBool(row.tiene_luz),
    tiene_escritura: parseBool(row.tiene_escritura),
    tiene_arboleda: parseBool(row.tiene_arboleda),
    tiene_rio: parseBool(row.tiene_rio),
    tiene_servicios: parseBool(row.tiene_servicios),
    pendiente_media_grados: parseNumber(row.pendiente_media_grados),
    ndvi_sombra_verano: parseNumber(row.ndvi_sombra_verano),
    distancia_rio_m: parseNumber(row.distancia_rio_m),
    riesgo_ambiental: riesgo,
    riesgo_orden: parseNumber(row.riesgo_orden) ?? defaultRiesgoOrden,
    campings_5km: parseNumber(row.campings_5km) ?? 0,
    distancia_camping_min_km: parseNumber(row.distancia_camping_min_km),
    nps_proxy_zona: parseNumber(row.nps_proxy_zona),
    precio_referencia_zona_m2: parseNumber(row.precio_referencia_zona_m2),
    descuento_vs_mediana_pct: parseNumber(row.descuento_vs_mediana_pct),
    es_oportunidad_p1: parseBool(row.es_oportunidad_p1),
    segmento_n: parseNumber(row.segmento_n) ?? 0,
    precio_referencia_segmento_m2: parseNumber(row.precio_referencia_segmento_m2),
    descuento_vs_segmento_pct: parseNumber(row.descuento_vs_segmento_pct),
    es_oportunidad_segmento: parseBool(row.es_oportunidad_segmento),
    titulo_publicacion: (row.titulo_publicacion ?? '').trim(),
    lat: coords?.lat ?? null,
    lon: coords?.lon ?? null,
    url_publicacion: sanitizeExternalUrl(row.url_publicacion),
    url_google_maps: sanitizeExternalUrl(row.url_google_maps),
  };
}

function mapRowToMetricaResumen(
  row: Record<string, string>,
  tipo: MetricaResumen['tipo_tabla']
): MetricaResumen | null {
  const id = (row.id_registro ?? '').trim();
  if (!id) return null;

  const rawTitulo = (row.titulo_publicacion ?? '').trim();
  const rawNombre = (row.metrica_nombre ?? '').trim();

  return {
    id_registro: id,
    tipo_tabla: tipo,
    titulo: tipo === 'topico_queja_gmaps' ? sanitizeTopicLabel(rawTitulo) : rawTitulo,
    metrica_nombre: tipo === 'topico_queja_gmaps' ? sanitizeTopicLabel(rawNombre) : rawNombre,
    metrica_cantidad: parseNumber(row.metrica_cantidad) ?? 0,
    metrica_porcentaje: parseNumber(row.metrica_porcentaje) ?? 0,
  };
}

function mapRowToCorrelacionEda(row: Record<string, string>): CorrelacionEda | null {
  const id = (row.id_registro ?? '').trim();
  if (!id) return null;

  return {
    id_registro: id,
    titulo: (row.titulo_publicacion ?? '').trim(),
    variable: (row.metrica_nombre ?? '').trim(),
    n: parseNumber(row.metrica_cantidad) ?? 0,
    eda_pearson_m2: parseNumber(row.eda_pearson_m2) ?? 0,
    eda_spearman_m2: parseNumber(row.eda_spearman_m2) ?? 0,
  };
}

/**
 * Parses the `Datos` sheet CSV and strictly segregates rows by `tipo_tabla`
 * so summary/NLP/correlation rows never mix with individual `lote` records.
 */
export function parseDatosCsv(csvText: string): DatosDataset {
  const parsed = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: true,
  });

  const dataset: DatosDataset = {
    lotes: [],
    infraestructura: [],
    estrellas: [],
    quejas: [],
    correlaciones: [],
  };

  for (const row of parsed.data) {
    const tipo = (row.tipo_tabla ?? '').trim();
    switch (tipo) {
      case 'lote': {
        const lote = mapRowToLote(row);
        if (lote) dataset.lotes.push(lote);
        break;
      }
      case 'infraestructura_lote': {
        const item = mapRowToMetricaResumen(row, 'infraestructura_lote');
        if (item) dataset.infraestructura.push(item);
        break;
      }
      case 'voz_turista_estrellas': {
        const item = mapRowToMetricaResumen(row, 'voz_turista_estrellas');
        if (item) dataset.estrellas.push(item);
        break;
      }
      case 'topico_queja_gmaps': {
        const item = mapRowToMetricaResumen(row, 'topico_queja_gmaps');
        if (item) dataset.quejas.push(item);
        break;
      }
      case 'eda_correlacion': {
        const corr = mapRowToCorrelacionEda(row);
        if (corr) dataset.correlaciones.push(corr);
        break;
      }
      default:
        break;
    }
  }

  return dataset;
}

/**
 * Parses the `Oportunidades_ML` sheet CSV into sanitized `OportunidadML` records
 * without exposing any seller PII fields.
 */
export function parseOportunidadesCsv(csvText: string): OportunidadML[] {
  const parsed = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: true,
  });

  const result: OportunidadML[] = [];

  for (const row of parsed.data) {
    const base = mapRowToLote(row);
    if (!base) continue;

    result.push({
      ...base,
      campings_2km: parseNumber(row.campings_2km) ?? 0,
      campings_10km: parseNumber(row.campings_10km) ?? 0,
      places_5km: parseNumber(row.places_5km) ?? 0,
      log_reviews_5km: parseNumber(row.log_reviews_5km),
      kw_lago_dique: parseBool(row.kw_lago_dique),
      kw_barrio_privado: parseBool(row.kw_barrio_privado),
      kw_ruta_asfalto: parseBool(row.kw_ruta_asfalto),
      kw_construido: parseBool(row.kw_construido),
      kw_financiacion: parseBool(row.kw_financiacion),
      kw_esquina: parseBool(row.kw_esquina),
      kw_vista: parseBool(row.kw_vista),
      kw_loteo: parseBool(row.kw_loteo),
      kw_gas: parseBool(row.kw_gas),
      kw_alambrado: parseBool(row.kw_alambrado),
      precio_modelo_m2: parseNumber(row.precio_modelo_m2) ?? 0,
      precio_modelo_total_usd: parseNumber(row.precio_modelo_total_usd) ?? 0,
      gap_arbitraje_pct: parseNumber(row.gap_arbitraje_pct) ?? 0,
      split_evaluacion: (row.split_evaluacion ?? '').trim(),
      es_oportunidad_ml: parseBool(row.es_oportunidad_ml),
      flag_revision: normalizeFlagRevision(row.flag_revision),
      ya_alertada: parseBool(row.ya_alertada),
      es_tienda_oficial: parseBool(row.es_tienda_oficial),
    });
  }

  return result;
}

async function fetchSheetCsv(sheetName: string, url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(
      `Error al cargar la hoja "${sheetName}" (HTTP ${response.status} ${response.statusText})`
    );
  }

  const text = await response.text();
  const trimmed = text.trim();
  if (!trimmed || trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html')) {
    throw new Error(
      `Respuesta inválida al descargar la hoja "${sheetName}": se esperaba CSV.`
    );
  }

  return text;
}

/**
 * Fetches and parses the live `Datos` sheet from Google Sheets GViz CSV.
 */
export async function fetchDatosLive(bustCache = true): Promise<DatosDataset> {
  const csvText = await fetchSheetCsv('Datos', getDatosCsvUrl(bustCache));
  return parseDatosCsv(csvText);
}

/**
 * Fetches and parses the live `Oportunidades_ML` sheet from Google Sheets GViz CSV.
 */
export async function fetchOportunidadesLive(bustCache = true): Promise<OportunidadML[]> {
  const csvText = await fetchSheetCsv('Oportunidades_ML', getOportunidadesCsvUrl(bustCache));
  return parseOportunidadesCsv(csvText);
}
