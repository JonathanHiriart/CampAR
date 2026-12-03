import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  CACHE_STORAGE_KEY,
  CACHE_VERSION,
  clearCache,
  readCache,
  writeCache,
} from '../cacheService';
import type { DatosDataset, OportunidadML } from '../../types/campar';

const sampleOp: OportunidadML = {
  id_registro: 'OP-CACHE-1',
  fecha_extraccion: '2026-12-01',
  valle_corredor: 'Punilla',
  barrio_localidad: 'Villa Giardino',
  precio_usd: 20000,
  superficie_m2: 800,
  banda_superficie: '<= 1.000 m2',
  banda_orden: 1,
  precio_m2_usd: 25,
  score_servicios: 3,
  tiene_agua: true,
  tiene_luz: true,
  tiene_escritura: true,
  tiene_arboleda: true,
  tiene_rio: false,
  tiene_servicios: true,
  pendiente_media_grados: 4,
  ndvi_sombra_verano: 0.6,
  distancia_rio_m: 200,
  riesgo_ambiental: 'BAJO',
  riesgo_orden: 1,
  campings_5km: 5,
  distancia_camping_min_km: 1.1,
  nps_proxy_zona: 4.5,
  precio_referencia_zona_m2: 40,
  descuento_vs_mediana_pct: 37.5,
  es_oportunidad_p1: true,
  segmento_n: 10,
  precio_referencia_segmento_m2: 38,
  descuento_vs_segmento_pct: 34.2,
  es_oportunidad_segmento: true,
  titulo_publicacion: 'Lote cacheado en Giardino',
  lat: -31.05,
  lon: -64.48,
  url_publicacion: 'https://terreno.mercadolibre.com.ar/OP-CACHE-1',
  url_google_maps: 'https://maps.google.com/?q=-31.05,-64.48',
  campings_2km: 2,
  campings_10km: 9,
  places_5km: 12,
  log_reviews_5km: 4.9,
  kw_lago_dique: false,
  kw_barrio_privado: false,
  kw_ruta_asfalto: true,
  kw_construido: false,
  kw_financiacion: false,
  kw_esquina: false,
  kw_vista: true,
  kw_loteo: false,
  kw_gas: false,
  kw_alambrado: false,
  precio_modelo_m2: 39,
  precio_modelo_total_usd: 31200,
  gap_arbitraje_pct: 35.9,
  split_evaluacion: 'OOT',
  es_oportunidad_ml: true,
  flag_revision: 'OK',
  ya_alertada: false,
  es_tienda_oficial: false,
};

const sampleDatos: DatosDataset = {
  lotes: [{ ...sampleOp, id_registro: 'LOTE-CACHE-1' }],
  infraestructura: [],
  estrellas: [],
  quejas: [],
  correlaciones: [],
};

describe('cacheService', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('persists and restores oportunidades, datos, and lastUpdated safely', () => {
    const updatedAt = new Date('2026-12-03T12:00:00.000Z');
    const ok = writeCache({
      oportunidades: [sampleOp],
      datos: sampleDatos,
      lastUpdated: updatedAt,
    });

    expect(ok).toBe(true);

    const restored = readCache();
    expect(restored).not.toBeNull();
    expect(restored?.oportunidades).toHaveLength(1);
    expect(restored?.oportunidades[0].id_registro).toBe('OP-CACHE-1');
    expect(restored?.datos.lotes).toHaveLength(1);
    expect(restored?.datos.lotes[0].id_registro).toBe('LOTE-CACHE-1');
    expect(restored?.lastUpdated?.toISOString()).toBe(updatedAt.toISOString());

    clearCache();
    expect(readCache()).toBeNull();
  });

  it('returns null without throwing when localStorage contains corrupted JSON or invalid structure', () => {
    window.localStorage.setItem(CACHE_STORAGE_KEY, '{not-valid-json');
    expect(readCache()).toBeNull();

    window.localStorage.setItem(
      CACHE_STORAGE_KEY,
      JSON.stringify({ version: CACHE_VERSION + 1, oportunidades: [], datos: sampleDatos })
    );
    expect(readCache()).toBeNull();

    window.localStorage.setItem(
      CACHE_STORAGE_KEY,
      JSON.stringify({ version: CACHE_VERSION, oportunidades: 'bad', datos: {} })
    );
    expect(readCache()).toBeNull();
  });

  it('tolerates invalid lastUpdated strings by falling back to null', () => {
    window.localStorage.setItem(
      CACHE_STORAGE_KEY,
      JSON.stringify({
        version: CACHE_VERSION,
        oportunidades: [sampleOp],
        datos: sampleDatos,
        lastUpdated: 'fecha-invalida',
      })
    );

    const restored = readCache();
    expect(restored).not.toBeNull();
    expect(restored?.oportunidades).toHaveLength(1);
    expect(restored?.lastUpdated).toBeNull();
  });

  it('does not throw when localStorage.setItem or getItem fails (e.g. quota exceeded / incognito)', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('QuotaExceededError', 'QuotaExceededError');
    });

    expect(() =>
      writeCache({
        oportunidades: [sampleOp],
        datos: sampleDatos,
        lastUpdated: new Date(),
      })
    ).not.toThrow();

    expect(
      writeCache({
        oportunidades: [sampleOp],
        datos: sampleDatos,
        lastUpdated: new Date(),
      })
    ).toBe(false);

    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new SecurityErrorLike('Access denied');
    });

    expect(() => readCache()).not.toThrow();
    expect(readCache()).toBeNull();
  });

  it('handles environments where window.localStorage access itself throws', () => {
    const descriptor = Object.getOwnPropertyDescriptor(window, 'localStorage');
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('localStorage disabled');
      },
    });

    try {
      expect(readCache()).toBeNull();
      expect(
        writeCache({
          oportunidades: [sampleOp],
          datos: sampleDatos,
          lastUpdated: new Date(),
        })
      ).toBe(false);
      expect(() => clearCache()).not.toThrow();
    } finally {
      if (descriptor) {
        Object.defineProperty(window, 'localStorage', descriptor);
      }
    }
  });
});

class SecurityErrorLike extends Error {}
