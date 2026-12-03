export type RiesgoAmbiental = 'BAJO' | 'MEDIO' | 'ALTO';

export type FlagRevision = 'OK' | 'REVISAR';

export type TipoTabla =
  | 'lote'
  | 'infraestructura_lote'
  | 'voz_turista_estrellas'
  | 'topico_queja_gmaps'
  | 'eda_correlacion';

export interface Coordenadas {
  lat: number;
  lon: number;
}

export interface Lote {
  id_registro: string;
  fecha_extraccion: string;
  valle_corredor: string;
  barrio_localidad: string;
  precio_usd: number;
  superficie_m2: number;
  banda_superficie: string;
  banda_orden: number;
  precio_m2_usd: number;
  score_servicios: number;
  tiene_agua: boolean;
  tiene_luz: boolean;
  tiene_escritura: boolean;
  tiene_arboleda: boolean;
  tiene_rio: boolean;
  tiene_servicios: boolean;
  pendiente_media_grados: number | null;
  ndvi_sombra_verano: number | null;
  distancia_rio_m: number | null;
  riesgo_ambiental: RiesgoAmbiental;
  riesgo_orden: number;
  campings_5km: number;
  distancia_camping_min_km: number | null;
  nps_proxy_zona: number | null;
  precio_referencia_zona_m2: number | null;
  descuento_vs_mediana_pct: number | null;
  es_oportunidad_p1: boolean;
  segmento_n: number;
  precio_referencia_segmento_m2: number | null;
  descuento_vs_segmento_pct: number | null;
  es_oportunidad_segmento: boolean;
  titulo_publicacion: string;
  lat: number | null;
  lon: number | null;
  url_publicacion: string | null;
  url_google_maps: string | null;
}

export interface OportunidadML extends Lote {
  campings_2km: number;
  campings_10km: number;
  places_5km: number;
  log_reviews_5km: number | null;
  kw_lago_dique: boolean;
  kw_barrio_privado: boolean;
  kw_ruta_asfalto: boolean;
  kw_construido: boolean;
  kw_financiacion: boolean;
  kw_esquina: boolean;
  kw_vista: boolean;
  kw_loteo: boolean;
  kw_gas: boolean;
  kw_alambrado: boolean;
  precio_modelo_m2: number;
  precio_modelo_total_usd: number;
  gap_arbitraje_pct: number;
  split_evaluacion: string;
  es_oportunidad_ml: boolean;
  flag_revision: FlagRevision;
  ya_alertada: boolean;
  es_tienda_oficial: boolean;
}

export interface MetricaResumen {
  id_registro: string;
  tipo_tabla: 'infraestructura_lote' | 'voz_turista_estrellas' | 'topico_queja_gmaps';
  titulo: string;
  metrica_nombre: string;
  metrica_cantidad: number;
  metrica_porcentaje: number;
}

export interface CorrelacionEda {
  id_registro: string;
  titulo: string;
  variable: string;
  n: number;
  eda_pearson_m2: number;
  eda_spearman_m2: number;
}

export interface DatosDataset {
  lotes: Lote[];
  infraestructura: MetricaResumen[];
  estrellas: MetricaResumen[];
  quejas: MetricaResumen[];
  correlaciones: CorrelacionEda[];
}

export interface FiltrosLotes {
  valle_corredor?: string;
  barrio_localidad?: string;
  riesgo_ambiental?: RiesgoAmbiental | 'Todos';
  banda_superficie?: string;
  precio_max_usd?: number | null;
  solo_oportunidades_segmento?: boolean;
  tiene_escritura?: boolean;
  tiene_agua?: boolean;
  tiene_luz?: boolean;
  busqueda?: string;
}

export interface FiltrosOportunidades {
  busqueda?: string;
  valle_corredor?: string;
  barrio_localidad?: string;
  banda_superficie?: string;
  flag_revision?: FlagRevision | 'Todos';
  precio_max_usd?: number | null;
  tiene_escritura?: boolean;
  tiene_agua?: boolean;
  tiene_luz?: boolean;
  solo_doble_validacion?: boolean;
}

export type OportunidadSortKey = 'gap_desc' | 'precio_asc' | 'precio_m2_asc';

export interface LocalidadResumen {
  barrio_localidad: string;
  valle_corredor: string;
  n: number;
  mediana_precio_m2_usd: number;
  mediana_pendiente_grados: number;
  pct_agua: number;
  pct_luz: number;
  pct_escritura: number;
  pct_oportunidades: number;
  riesgo_bajo: number;
  riesgo_medio: number;
  riesgo_alto: number;
  riesgo_predominante: RiesgoAmbiental;
  mediana_nps_proxy_zona: number;
  mediana_ndvi_sombra_verano: number;
}

export interface HeatMatrixBanda {
  banda_superficie: string;
  banda_orden: number;
}

export interface HeatMatrixCell {
  barrio_localidad: string;
  banda_superficie: string;
  banda_orden: number;
  n: number;
  pct_oportunidades: number;
  descuento_promedio_pct: number;
}

export interface HeatMatrixData {
  localidades: string[];
  bandas: HeatMatrixBanda[];
  cells: Record<string, Record<string, HeatMatrixCell>>;
}

export interface ValleRiesgoResumen {
  valle_corredor: string;
  riesgo_ambiental: RiesgoAmbiental;
  riesgo_orden: number;
  n: number;
  mediana_precio_m2_usd: number;
}
