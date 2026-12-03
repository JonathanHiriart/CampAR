import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  SPREADSHEET_ID,
  OPORTUNIDADES_CSV_URL,
  DATOS_CSV_URL,
  getOportunidadesCsvUrl,
  getDatosCsvUrl,
  parseDatosCsv,
  parseOportunidadesCsv,
  fetchDatosLive,
  fetchOportunidadesLive,
} from '../sheetsService';

const SAMPLE_DATOS_CSV = `"tipo_tabla","id_registro","fecha_extraccion","valle_corredor","barrio_localidad","precio_usd","superficie_m2","banda_superficie","banda_orden","precio_m2_usd","score_servicios","tiene_agua","tiene_luz","tiene_escritura","tiene_arboleda","tiene_rio","tiene_servicios","pendiente_media_grados","ndvi_sombra_verano","distancia_rio_m","riesgo_ambiental","riesgo_orden","campings_5km","distancia_camping_min_km","nps_proxy_zona","precio_referencia_zona_m2","descuento_vs_mediana_pct","es_oportunidad_p1","segmento_n","precio_referencia_segmento_m2","descuento_vs_segmento_pct","es_oportunidad_segmento","titulo_publicacion","lat_eff","lon_eff","coordenadas_gmaps","url_publicacion","url_google_maps","metrica_nombre","metrica_cantidad","metrica_porcentaje","eda_pearson_m2","eda_spearman_m2","telefono","vendedor_nombre"
"lote","MLA1473773319","2026-11-16","Valle de Calamuchita","Los Reartes","32000","1409","1.001 - 3.000 m2","2","22.71","2","1","1","0","0","1","1","7.1","0.68","72","MEDIO","2","4","2.65","21.19","21.1","0.39","FALSE","72","21.44","-5.92","FALSE","Lotes En Country Puerto Del Aguila","-32","-65","-31.842349,-64.553618","https://terreno.mercadolibre.com.ar/MLA-1473773319","https://www.google.com/maps/search/?api=1&query=-31.842349,-64.5536185","","","","","","+549351000000","Juan Perez"
"lote","MLA9999999999","2026-11-16","Valle de Punilla","Capilla del Monte","15000","1000","<= 1.000 m2","1","15","3","1","1","1","1","0","1","4.5","0.75","250","BAJO","1","3","1.2","60","20","25","TRUE","20","20","25","TRUE","Lote Seguro XSS Test","-30.85","-64.52","-30.85,-64.52","javascript:alert(1)","data:text/html,xss","","","","","","+549351111111","Maria Lopez"
"infraestructura_lote","INFRA-tiene_agua","","Todos","Sierras de Córdoba","","","","","","","","","","","","","","","","","","","","","","","FALSE","","","","FALSE","Agua corriente / red","","","","","","Agua corriente / red","555","62.08","","","","",""
"voz_turista_estrellas","STAR-5","","Todos","Sierras de Córdoba","","","","","","","","","","","","","","","","","","","","","","","FALSE","","","","FALSE","Reseñas Google Maps 5 estrellas","","","","","","5_estrellas","1285","73.26","","","","",""
"topico_queja_gmaps","QUEJA-1","","Todos","Sierras de Córdoba","","","","","","","","","","","","","","","","","","","","","","","FALSE","","","","FALSE","br, atencion, dia, mala, rio","","","","","","Cluster #1: br, atencion, dia, mala, rio","469","75","","","","",""
"eda_correlacion","EDA-superficie_m2","","Todos","Sierras de Córdoba","","","","","","","","","","","","","","","","","","","","","","","FALSE","","","","FALSE","Correlación superficie_m2 vs precio_m2_usd","","","","","","superficie_m2","894","","-0.31","-0.65","",""
"resumen_desconocido","UNKNOWN-1","","Todos","Sierras de Córdoba","","","","","","","","","","","","","","","","","","","","","","","FALSE","","","","FALSE","Fila que no debe mezclarse","","","","","","","","","",""`;

const SAMPLE_OPORTUNIDADES_CSV = `"id_registro","fecha_extraccion","valle_corredor","barrio_localidad","precio_usd","superficie_m2","banda_superficie","banda_orden","precio_m2_usd","score_servicios","tiene_agua","tiene_luz","tiene_escritura","tiene_arboleda","tiene_rio","tiene_servicios","pendiente_media_grados","ndvi_sombra_verano","distancia_rio_m","riesgo_ambiental","riesgo_orden","campings_5km","distancia_camping_min_km","nps_proxy_zona","precio_referencia_zona_m2","descuento_vs_mediana_pct","es_oportunidad_p1","segmento_n","precio_referencia_segmento_m2","descuento_vs_segmento_pct","es_oportunidad_segmento","titulo_publicacion","lat_eff","lon_eff","coordenadas_gmaps","url_publicacion","url_google_maps","campings_2km","campings_10km","places_5km","log_reviews_5km","kw_lago_dique","kw_barrio_privado","kw_ruta_asfalto","kw_construido","kw_financiacion","kw_esquina","kw_vista","kw_loteo","kw_gas","kw_alambrado","precio_modelo_m2","precio_modelo_total_usd","gap_arbitraje_pct","split_evaluacion","es_oportunidad_ml","flag_revision","ya_alertada","es_tienda_oficial","vendedor","telefono"
"MLA4071118058","2026-11-16","Valle de Punilla","Villa Giardino","7500","2000","1.001 - 3.000 m2","2","3.75","3","1","1","1","0","0","1","8.9","0.66","310","BAJO","1","5","1.89","32.39","16.55","77.34","TRUE","31","16.67","77.5","TRUE","Huerta Grande Lote En Barrio Romerillo ","-31.059642","-64.480527","-31.059642,-64.480527","https://terreno.mercadolibre.com.ar/MLA-4071118058","https://www.google.com/maps/search/?api=1&query=-31.0596425,-64.4805272","2","7","11","8.26821888","0","0","0","1","1","0","1","0","0","0","6.42","12840","41.59","produccion_unseen","TRUE","OK","FALSE","FALSE","Inmobiliaria Test","351-555-1234"`;

describe('sheetsService URLs', () => {
  it('exposes exact Spreadsheet ID and GViz CSV URLs with optional cache busting', () => {
    expect(SPREADSHEET_ID).toBe('1BNlgTgqtFIZQzcURtSuhogBMGLJ760-801peRsZrGvI');
    expect(OPORTUNIDADES_CSV_URL).toContain('sheet=Oportunidades_ML');
    expect(DATOS_CSV_URL).toContain('sheet=Datos');
    expect(getOportunidadesCsvUrl(false)).toBe(OPORTUNIDADES_CSV_URL);
    expect(getDatosCsvUrl(false)).toBe(DATOS_CSV_URL);
    expect(getOportunidadesCsvUrl(true)).toMatch(/&_t=\d+$/);
    expect(getDatosCsvUrl(true)).toMatch(/&_t=\d+$/);
  });
});

describe('parseDatosCsv', () => {
  it('separates tipo_tabla strictly without mixing summary rows into lotes', () => {
    const dataset = parseDatosCsv(SAMPLE_DATOS_CSV);

    expect(dataset.lotes).toHaveLength(2);
    expect(dataset.infraestructura).toHaveLength(1);
    expect(dataset.estrellas).toHaveLength(1);
    expect(dataset.quejas).toHaveLength(1);
    expect(dataset.correlaciones).toHaveLength(1);

    const first = dataset.lotes[0];
    expect(first.id_registro).toBe('MLA1473773319');
    expect(first.precio_usd).toBe(32000);
    expect(first.precio_m2_usd).toBe(22.71);
    expect(first.riesgo_ambiental).toBe('MEDIO');
    expect(first.tiene_agua).toBe(true);
    expect(first.tiene_escritura).toBe(false);
    // Uses precise coordenadas_gmaps instead of rounded -32,-65
    expect(first.lat).toBeCloseTo(-31.842349, 6);
    expect(first.lon).toBeCloseTo(-64.553618, 6);

    // Rejects unsafe URLs
    const second = dataset.lotes[1];
    expect(second.url_publicacion).toBeNull();
    expect(second.url_google_maps).toBeNull();

    // Strips PII fields completely (Ley 25.326)
    expect('telefono' in first).toBe(false);
    expect('vendedor_nombre' in first).toBe(false);

    // Cleans residual `br` tokens from NLP topic labels
    expect(dataset.quejas[0].titulo).toBe('atencion, dia, mala, rio');
    expect(dataset.quejas[0].metrica_nombre).toBe('Cluster #1: atencion, dia, mala, rio');

    // Parses EDA correlations
    expect(dataset.correlaciones[0]).toEqual({
      id_registro: 'EDA-superficie_m2',
      titulo: 'Correlación superficie_m2 vs precio_m2_usd',
      variable: 'superficie_m2',
      n: 894,
      eda_pearson_m2: -0.31,
      eda_spearman_m2: -0.65,
    });
  });
});

describe('parseOportunidadesCsv', () => {
  it('parses Oportunidades_ML rows with ML valuation fields and strips PII', () => {
    const ops = parseOportunidadesCsv(SAMPLE_OPORTUNIDADES_CSV);
    expect(ops).toHaveLength(1);

    const op = ops[0];
    expect(op.id_registro).toBe('MLA4071118058');
    expect(op.precio_usd).toBe(7500);
    expect(op.precio_modelo_m2).toBe(6.42);
    expect(op.precio_modelo_total_usd).toBe(12840);
    expect(op.gap_arbitraje_pct).toBe(41.59);
    expect(op.es_oportunidad_ml).toBe(true);
    expect(op.es_oportunidad_segmento).toBe(true);
    expect(op.flag_revision).toBe('OK');
    expect(op.kw_financiacion).toBe(true);
    expect(op.kw_lago_dique).toBe(false);
    expect(op.lat).toBeCloseTo(-31.059642, 6);
    expect(op.lon).toBeCloseTo(-64.480527, 6);
    expect(op.url_publicacion).toBe('https://terreno.mercadolibre.com.ar/MLA-4071118058');

    // PII excluded
    expect('vendedor' in op).toBe(false);
    expect('telefono' in op).toBe(false);
  });
});

describe('live fetch helpers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('fetchDatosLive appends cache-buster and parses CSV', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      text: async () => SAMPLE_DATOS_CSV,
    } as Response);

    const data = await fetchDatosLive();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const calledUrl = String(fetchMock.mock.calls[0][0]);
    expect(calledUrl).toContain('sheet=Datos');
    expect(calledUrl).toMatch(/&_t=\d+$/);
    expect(data.lotes).toHaveLength(2);
  });

  it('fetchOportunidadesLive throws clear HTTP errors and rejects HTML error responses', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 503,
      statusText: 'Service Unavailable',
      text: async () => '',
    } as Response);

    await expect(fetchOportunidadesLive()).rejects.toThrow(/Oportunidades_ML.*503/);

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      statusText: 'OK',
      text: async () => '<!DOCTYPE html><html><body>Error</body></html>',
    } as Response);

    await expect(fetchOportunidadesLive()).rejects.toThrow(/Oportunidades_ML/);
  });
});
