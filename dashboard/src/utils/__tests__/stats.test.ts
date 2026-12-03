import { describe, it, expect } from 'vitest';
import type { Lote, OportunidadML } from '../../types/campar';
import {
  median,
  mean,
  skewness,
  pearson,
  spearman,
  filterLotes,
  filterOportunidades,
  isDobleValidacion,
  sortOportunidades,
  groupByLocalidad,
  buildHeatMatrix,
  groupByValleRiesgo,
} from '../stats';

function makeLote(overrides: Partial<Lote> = {}): Lote {
  return {
    id_registro: 'MLA1',
    fecha_extraccion: '2026-11-16',
    valle_corredor: 'Valle de Punilla',
    barrio_localidad: 'Villa Giardino',
    precio_usd: 20000,
    superficie_m2: 1000,
    banda_superficie: '<= 1.000 m2',
    banda_orden: 1,
    precio_m2_usd: 20,
    score_servicios: 2,
    tiene_agua: true,
    tiene_luz: true,
    tiene_escritura: false,
    tiene_arboleda: false,
    tiene_rio: false,
    tiene_servicios: true,
    pendiente_media_grados: 6,
    ndvi_sombra_verano: 0.65,
    distancia_rio_m: 300,
    riesgo_ambiental: 'BAJO',
    riesgo_orden: 1,
    campings_5km: 3,
    distancia_camping_min_km: 1.5,
    nps_proxy_zona: 45,
    precio_referencia_zona_m2: 25,
    descuento_vs_mediana_pct: 20,
    es_oportunidad_p1: true,
    segmento_n: 15,
    precio_referencia_segmento_m2: 25,
    descuento_vs_segmento_pct: 20,
    es_oportunidad_segmento: true,
    titulo_publicacion: 'Lote en Villa Giardino',
    lat: -31.05,
    lon: -64.48,
    url_publicacion: 'https://terreno.mercadolibre.com.ar/MLA-1',
    url_google_maps: 'https://www.google.com/maps/search/?api=1&query=-31.05,-64.48',
    ...overrides,
  };
}

function makeOportunidad(overrides: Partial<OportunidadML> = {}): OportunidadML {
  return {
    ...makeLote(),
    campings_2km: 1,
    campings_10km: 5,
    places_5km: 4,
    log_reviews_5km: 6.1,
    kw_lago_dique: false,
    kw_barrio_privado: false,
    kw_ruta_asfalto: false,
    kw_construido: false,
    kw_financiacion: false,
    kw_esquina: false,
    kw_vista: true,
    kw_loteo: false,
    kw_gas: false,
    kw_alambrado: false,
    precio_modelo_m2: 30,
    precio_modelo_total_usd: 30000,
    gap_arbitraje_pct: 33.3,
    split_evaluacion: 'produccion_unseen',
    es_oportunidad_ml: true,
    flag_revision: 'OK',
    ya_alertada: false,
    es_tienda_oficial: false,
    ...overrides,
  };
}

describe('descriptive statistics', () => {
  it('computes median safely including empty, odd, even, and non-finite inputs', () => {
    expect(median([])).toBe(0);
    expect(median([Number.NaN, Infinity])).toBe(0);
    expect(median([10])).toBe(10);
    expect(median([30, 10, 20])).toBe(20);
    expect(median([40, 10, 20, 30])).toBe(25);
    const input = [3, 1, 2];
    expect(median(input)).toBe(2);
    expect(input).toEqual([3, 1, 2]);
  });

  it('computes mean safely', () => {
    expect(mean([])).toBe(0);
    expect(mean([10, 20, 30])).toBe(20);
    expect(mean([10, Number.NaN, 20])).toBe(15);
  });

  it('computes skewness for symmetric, right-skewed, left-skewed, and edge cases', () => {
    expect(skewness([])).toBe(0);
    expect(skewness([1, 2])).toBe(0);
    expect(skewness([5, 5, 5, 5])).toBe(0);
    expect(skewness([1, 2, 3, 4, 5])).toBeCloseTo(0, 10);
    expect(skewness([1, 2, 2, 3, 20])).toBeGreaterThan(1);
    expect(skewness([1, 18, 19, 19, 20])).toBeLessThan(-1);
  });
});

describe('pearson and spearman correlations', () => {
  it('computes exact Pearson correlation and handles edge cases', () => {
    expect(pearson([], [])).toBe(0);
    expect(pearson([1], [2])).toBe(0);
    expect(pearson([2, 2, 2], [1, 2, 3])).toBe(0);
    expect(pearson([1, 2, 3, 4], [2, 4, 6, 8])).toBeCloseTo(1, 10);
    expect(pearson([1, 2, 3, 4], [8, 6, 4, 2])).toBeCloseTo(-1, 10);
    expect(pearson([1, 2, Number.NaN, 4], [2, 4, 100, 8])).toBeCloseTo(1, 10);
  });

  it('computes Spearman correlation including non-linear monotonic data and ties', () => {
    expect(spearman([], [])).toBe(0);
    expect(spearman([1], [2])).toBe(0);
    expect(spearman([3, 3, 3], [1, 2, 3])).toBe(0);
    // Monotonic non-linear: y = x^2
    expect(spearman([1, 2, 3, 4, 5], [1, 4, 9, 16, 25])).toBeCloseTo(1, 10);
    // Inverted monotonic
    expect(spearman([1, 2, 3, 4, 5], [100, 50, 20, 5, 1])).toBeCloseTo(-1, 10);
    // Ties with mid-ranks: [10, 20, 20, 30] -> ranks [1, 2.5, 2.5, 4]
    expect(spearman([10, 20, 20, 30], [1, 2, 3, 4])).toBeCloseTo(0.948683298, 6);
  });
});

describe('filterLotes and filterOportunidades', () => {
  it('filters lotes by valley, locality, risk, surface band, budget, services, and search text', () => {
    const lotes = [
      makeLote({
        id_registro: 'L1',
        valle_corredor: 'Valle de Punilla',
        barrio_localidad: 'Villa Giardino',
        riesgo_ambiental: 'BAJO',
        banda_superficie: '<= 1.000 m2',
        precio_usd: 12000,
        tiene_escritura: true,
        tiene_agua: true,
        tiene_luz: true,
        es_oportunidad_segmento: true,
        titulo_publicacion: 'Hermoso lote con vista panorámica',
      }),
      makeLote({
        id_registro: 'L2',
        valle_corredor: 'Valle de Calamuchita',
        barrio_localidad: 'Los Reartes',
        riesgo_ambiental: 'ALTO',
        banda_superficie: '3.001 - 10.000 m2',
        precio_usd: 50000,
        tiene_escritura: false,
        tiene_agua: false,
        tiene_luz: false,
        es_oportunidad_segmento: false,
        titulo_publicacion: 'Fracción serrana',
      }),
    ];

    expect(filterLotes(lotes, {})).toHaveLength(2);
    expect(filterLotes(lotes, { valle_corredor: 'Todos', riesgo_ambiental: 'Todos' })).toHaveLength(2);
    expect(filterLotes(lotes, { valle_corredor: 'Valle de Calamuchita' }).map((l) => l.id_registro)).toEqual(['L2']);
    expect(filterLotes(lotes, { riesgo_ambiental: 'BAJO', precio_max_usd: 15000 }).map((l) => l.id_registro)).toEqual(['L1']);
    expect(filterLotes(lotes, { solo_oportunidades_segmento: true, tiene_escritura: true }).map((l) => l.id_registro)).toEqual(['L1']);
    expect(filterLotes(lotes, { busqueda: 'PANORÁMICA' }).map((l) => l.id_registro)).toEqual(['L1']);
    expect(filterLotes(lotes, { busqueda: 'reartes' }).map((l) => l.id_registro)).toEqual(['L2']);
  });

  it('filters oportunidades by flag_revision, doble validacion, and shared criteria', () => {
    const ops = [
      makeOportunidad({
        id_registro: 'O1',
        flag_revision: 'OK',
        precio_usd: 8000,
        precio_m2_usd: 12,
        gap_arbitraje_pct: 40,
        tiene_agua: true,
        es_oportunidad_ml: true,
        es_oportunidad_segmento: true,
      }),
      makeOportunidad({
        id_registro: 'O2',
        flag_revision: 'REVISAR',
        precio_usd: 25000,
        precio_m2_usd: 25,
        gap_arbitraje_pct: 20,
        tiene_agua: false,
        es_oportunidad_ml: true,
        es_oportunidad_segmento: false,
      }),
      makeOportunidad({
        id_registro: 'O3',
        flag_revision: 'OK',
        precio_usd: 15000,
        precio_m2_usd: 10,
        gap_arbitraje_pct: 55,
        tiene_agua: true,
        es_oportunidad_ml: true,
        es_oportunidad_segmento: false,
      }),
    ];

    expect(filterOportunidades(ops, { flag_revision: 'Todos' })).toHaveLength(3);
    expect(filterOportunidades(ops, { flag_revision: 'OK' }).map((o) => o.id_registro)).toEqual(['O1', 'O3']);
    expect(filterOportunidades(ops, { flag_revision: 'REVISAR' }).map((o) => o.id_registro)).toEqual(['O2']);
    expect(filterOportunidades(ops, { tiene_agua: true, precio_max_usd: 10000 }).map((o) => o.id_registro)).toEqual(['O1']);
    expect(filterOportunidades(ops, { solo_doble_validacion: true }).map((o) => o.id_registro)).toEqual(['O1']);
    expect(isDobleValidacion(ops[1], new Set(['O2']))).toBe(true);
    expect(sortOportunidades(ops, 'gap_desc').map((o) => o.id_registro)).toEqual(['O3', 'O1', 'O2']);
    expect(sortOportunidades(ops, 'precio_asc').map((o) => o.id_registro)).toEqual(['O1', 'O3', 'O2']);
    expect(sortOportunidades(ops, 'precio_m2_asc').map((o) => o.id_registro)).toEqual(['O3', 'O1', 'O2']);
  });
});

describe('groupByLocalidad, buildHeatMatrix, and groupByValleRiesgo', () => {
  const sampleLotes = [
    makeLote({
      id_registro: 'A1',
      valle_corredor: 'Valle de Punilla',
      barrio_localidad: 'La Cumbre',
      banda_superficie: '<= 1.000 m2',
      banda_orden: 1,
      precio_m2_usd: 30,
      pendiente_media_grados: 8,
      tiene_agua: true,
      tiene_luz: true,
      tiene_escritura: true,
      es_oportunidad_segmento: true,
      descuento_vs_segmento_pct: 40,
      riesgo_ambiental: 'BAJO',
      riesgo_orden: 1,
      nps_proxy_zona: 60,
      ndvi_sombra_verano: 0.7,
    }),
    makeLote({
      id_registro: 'A2',
      valle_corredor: 'Valle de Punilla',
      barrio_localidad: 'La Cumbre',
      banda_superficie: '1.001 - 3.000 m2',
      banda_orden: 2,
      precio_m2_usd: 10,
      pendiente_media_grados: 14,
      tiene_agua: true,
      tiene_luz: false,
      tiene_escritura: false,
      es_oportunidad_segmento: false,
      descuento_vs_segmento_pct: -10,
      riesgo_ambiental: 'ALTO',
      riesgo_orden: 3,
      nps_proxy_zona: 50,
      ndvi_sombra_verano: 0.5,
    }),
    makeLote({
      id_registro: 'B1',
      valle_corredor: 'Valle de Calamuchita',
      barrio_localidad: 'Los Reartes',
      banda_superficie: '1.001 - 3.000 m2',
      banda_orden: 2,
      precio_m2_usd: 25,
      pendiente_media_grados: 5,
      tiene_agua: false,
      tiene_luz: true,
      tiene_escritura: true,
      es_oportunidad_segmento: true,
      descuento_vs_segmento_pct: 30,
      riesgo_ambiental: 'MEDIO',
      riesgo_orden: 2,
      nps_proxy_zona: 30,
      ndvi_sombra_verano: 0.6,
    }),
  ];

  it('aggregates locality metrics with medians, service percentages, and risk counts', () => {
    expect(groupByLocalidad([])).toEqual([]);
    const grouped = groupByLocalidad(sampleLotes);
    expect(grouped).toHaveLength(2);

    // Sorted by mediana_precio_m2_usd descending: Los Reartes (25) > La Cumbre (20)
    expect(grouped[0].barrio_localidad).toBe('Los Reartes');
    expect(grouped[0].mediana_precio_m2_usd).toBe(25);
    expect(grouped[0].riesgo_predominante).toBe('MEDIO');

    const laCumbre = grouped[1];
    expect(laCumbre.barrio_localidad).toBe('La Cumbre');
    expect(laCumbre.n).toBe(2);
    expect(laCumbre.mediana_precio_m2_usd).toBe(20);
    expect(laCumbre.mediana_pendiente_grados).toBe(11);
    expect(laCumbre.pct_agua).toBe(100);
    expect(laCumbre.pct_luz).toBe(50);
    expect(laCumbre.pct_escritura).toBe(50);
    expect(laCumbre.pct_oportunidades).toBe(50);
    expect(laCumbre.riesgo_bajo).toBe(1);
    expect(laCumbre.riesgo_medio).toBe(0);
    expect(laCumbre.riesgo_alto).toBe(1);
    // Conservative tie-breaker favors ALTO over BAJO
    expect(laCumbre.riesgo_predominante).toBe('ALTO');
    expect(laCumbre.mediana_nps_proxy_zona).toBe(55);
    expect(laCumbre.mediana_ndvi_sombra_verano).toBeCloseTo(0.6, 5);
  });

  it('builds heat matrix ordered by banda_orden with opportunity rate and avg discount', () => {
    expect(buildHeatMatrix([])).toEqual({ localidades: [], bandas: [], cells: {} });

    const matrix = buildHeatMatrix(sampleLotes);
    expect(matrix.localidades).toEqual(['La Cumbre', 'Los Reartes']);
    expect(matrix.bandas).toEqual([
      { banda_superficie: '<= 1.000 m2', banda_orden: 1 },
      { banda_superficie: '1.001 - 3.000 m2', banda_orden: 2 },
    ]);

    expect(matrix.cells['La Cumbre']['<= 1.000 m2']).toEqual({
      barrio_localidad: 'La Cumbre',
      banda_superficie: '<= 1.000 m2',
      banda_orden: 1,
      n: 1,
      pct_oportunidades: 100,
      descuento_promedio_pct: 40,
    });
    expect(matrix.cells['Los Reartes']['<= 1.000 m2']).toBeUndefined();
    expect(matrix.cells['Los Reartes']['1.001 - 3.000 m2'].n).toBe(1);
  });

  it('groups by valle_corredor and riesgo_ambiental', () => {
    const valleRiesgo = groupByValleRiesgo(sampleLotes);
    expect(valleRiesgo).toEqual([
      {
        valle_corredor: 'Valle de Calamuchita',
        riesgo_ambiental: 'MEDIO',
        riesgo_orden: 2,
        n: 1,
        mediana_precio_m2_usd: 25,
      },
      {
        valle_corredor: 'Valle de Punilla',
        riesgo_ambiental: 'BAJO',
        riesgo_orden: 1,
        n: 1,
        mediana_precio_m2_usd: 30,
      },
      {
        valle_corredor: 'Valle de Punilla',
        riesgo_ambiental: 'ALTO',
        riesgo_orden: 3,
        n: 1,
        mediana_precio_m2_usd: 10,
      },
    ]);
  });
});
