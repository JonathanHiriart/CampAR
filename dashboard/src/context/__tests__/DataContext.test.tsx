import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, act, fireEvent } from '@testing-library/react';
import { DataProvider, useData } from '../DataContext';
import { readCache, writeCache } from '../../services/cacheService';
import * as sheetsService from '../../services/sheetsService';
import type { DatosDataset, OportunidadML } from '../../types/campar';

const mockOportunidades: OportunidadML[] = [
  {
    id_registro: 'OP-1',
    fecha_extraccion: '2026-12-01',
    valle_corredor: 'Punilla',
    barrio_localidad: 'Villa Carlos Paz',
    precio_usd: 25000,
    superficie_m2: 500,
    banda_superficie: '400-700m2',
    banda_orden: 2,
    precio_m2_usd: 50,
    score_servicios: 4,
    tiene_agua: true,
    tiene_luz: true,
    tiene_escritura: true,
    tiene_arboleda: true,
    tiene_rio: false,
    tiene_servicios: true,
    pendiente_media_grados: 4.5,
    ndvi_sombra_verano: 0.45,
    distancia_rio_m: 320,
    riesgo_ambiental: 'BAJO',
    riesgo_orden: 1,
    campings_5km: 6,
    distancia_camping_min_km: 1.2,
    nps_proxy_zona: 4.4,
    precio_referencia_zona_m2: 75,
    descuento_vs_mediana_pct: 33.3,
    es_oportunidad_p1: true,
    segmento_n: 12,
    precio_referencia_segmento_m2: 72,
    descuento_vs_segmento_pct: 30.5,
    es_oportunidad_segmento: true,
    titulo_publicacion: 'Lote arbolado en Punilla',
    lat: -31.42,
    lon: -64.49,
    url_publicacion: 'https://inmuebles.mercadolibre.com.ar/MLA-1',
    url_google_maps: 'https://maps.google.com/?q=-31.42,-64.49',
    campings_2km: 2,
    campings_10km: 12,
    places_5km: 18,
    log_reviews_5km: 5.2,
    kw_lago_dique: false,
    kw_barrio_privado: false,
    kw_ruta_asfalto: true,
    kw_construido: false,
    kw_financiacion: false,
    kw_esquina: false,
    kw_vista: true,
    kw_loteo: false,
    kw_gas: false,
    kw_alambrado: true,
    precio_modelo_m2: 78,
    precio_modelo_total_usd: 39000,
    gap_arbitraje_pct: 35.9,
    split_evaluacion: 'OOT',
    es_oportunidad_ml: true,
    flag_revision: 'OK',
    ya_alertada: false,
    es_tienda_oficial: false,
  },
];

const mockDatos: DatosDataset = {
  lotes: [
    {
      ...mockOportunidades[0],
      id_registro: 'LOTE-10',
      es_oportunidad_segmento: true,
    },
    {
      ...mockOportunidades[0],
      id_registro: 'LOTE-20',
      es_oportunidad_segmento: false,
    },
  ],
  infraestructura: [],
  estrellas: [],
  quejas: [],
  correlaciones: [],
};

function TestConsumer() {
  const {
    oportunidades,
    datos,
    loading,
    loadingDatos,
    isRefreshing,
    error,
    lastUpdated,
    reload,
    selectedLoteId,
    openFicha,
    closeFicha,
    getLoteById,
    getOportunidadById,
    oportunidadesSegmentoIds,
  } = useData();

  return (
    <div>
      <span data-testid="loading">{String(loading)}</span>
      <span data-testid="loading-datos">{String(Boolean(loadingDatos))}</span>
      <span data-testid="refreshing">{String(isRefreshing)}</span>
      <span data-testid="error">{error ?? ''}</span>
      <span data-testid="op-count">{oportunidades.length}</span>
      <span data-testid="lotes-count">{datos.lotes.length}</span>
      <span data-testid="last-updated">{lastUpdated ? 'set' : 'null'}</span>
      <span data-testid="selected-id">{selectedLoteId ?? 'none'}</span>
      <span data-testid="lote-lookup">{getLoteById('LOTE-10')?.id_registro ?? 'missing'}</span>
      <span data-testid="op-lookup">{getOportunidadById('OP-1')?.id_registro ?? 'missing'}</span>
      <span data-testid="seg-ids">{Array.from(oportunidadesSegmentoIds).sort().join(',')}</span>
      <button onClick={() => void reload()}>Recargar</button>
      <button onClick={() => openFicha('OP-1')}>Abrir</button>
      <button onClick={() => closeFicha()}>Cerrar</button>
    </div>
  );
}

describe('DataContext', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('loads oportunidades and datos in parallel on mount and populates lookups & segment set', async () => {
    const opSpy = vi
      .spyOn(sheetsService, 'fetchOportunidadesLive')
      .mockResolvedValue(mockOportunidades);
    const datosSpy = vi.spyOn(sheetsService, 'fetchDatosLive').mockResolvedValue(mockDatos);

    render(
      <DataProvider>
        <TestConsumer />
      </DataProvider>
    );

    expect(screen.getByTestId('loading').textContent).toBe('true');

    await waitFor(() => {
      expect(screen.getByTestId('loading').textContent).toBe('false');
    });

    expect(opSpy).toHaveBeenCalledTimes(1);
    expect(datosSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('op-count').textContent).toBe('1');
    expect(screen.getByTestId('lotes-count').textContent).toBe('2');
    expect(screen.getByTestId('last-updated').textContent).toBe('set');
    expect(screen.getByTestId('lote-lookup').textContent).toBe('LOTE-10');
    expect(screen.getByTestId('op-lookup').textContent).toBe('OP-1');
    expect(screen.getByTestId('seg-ids').textContent).toBe('LOTE-10,OP-1');
    expect(screen.getByTestId('error').textContent).toBe('');
  });

  it('manages selectedLoteId via openFicha and closeFicha', async () => {
    vi.spyOn(sheetsService, 'fetchOportunidadesLive').mockResolvedValue(mockOportunidades);
    vi.spyOn(sheetsService, 'fetchDatosLive').mockResolvedValue(mockDatos);

    render(
      <DataProvider>
        <TestConsumer />
      </DataProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading').textContent).toBe('false');
    });

    expect(screen.getByTestId('selected-id').textContent).toBe('none');
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    expect(screen.getByTestId('selected-id').textContent).toBe('OP-1');
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(screen.getByTestId('selected-id').textContent).toBe('none');
  });

  it('handles fetch errors and recovers on reload()', async () => {
    const opSpy = vi
      .spyOn(sheetsService, 'fetchOportunidadesLive')
      .mockRejectedValueOnce(new Error('Fallo de red'))
      .mockResolvedValueOnce(mockOportunidades);
    vi.spyOn(sheetsService, 'fetchDatosLive').mockResolvedValue(mockDatos);

    render(
      <DataProvider>
        <TestConsumer />
      </DataProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading').textContent).toBe('false');
    });

    expect(screen.getByTestId('error').textContent).toContain('Fallo de red');

    fireEvent.click(screen.getByRole('button', { name: 'Recargar' }));

    await waitFor(() => {
      expect(screen.getByTestId('error').textContent).toBe('');
      expect(screen.getByTestId('op-count').textContent).toBe('1');
    });

    expect(opSpy).toHaveBeenCalledTimes(2);
  });

  it('sets isRefreshing during reload after initial load', async () => {
    let resolveSecond!: (value: OportunidadML[]) => void;

    vi.spyOn(sheetsService, 'fetchOportunidadesLive')
      .mockResolvedValueOnce(mockOportunidades)
      .mockImplementationOnce(
        () =>
          new Promise<OportunidadML[]>((resolve) => {
            resolveSecond = resolve;
          })
      );
    vi.spyOn(sheetsService, 'fetchDatosLive').mockResolvedValue(mockDatos);

    render(
      <DataProvider>
        <TestConsumer />
      </DataProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading').textContent).toBe('false');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Recargar' }));
    expect(screen.getByTestId('refreshing').textContent).toBe('true');

    await act(async () => {
      resolveSecond(mockOportunidades);
    });

    await waitFor(() => {
      expect(screen.getByTestId('refreshing').textContent).toBe('false');
    });
  });

  it('hydrates immediately from cache (stale-while-revalidate) and refreshes in background', async () => {
    const cachedDate = new Date('2026-12-02T10:00:00.000Z');
    writeCache({
      oportunidades: mockOportunidades,
      datos: mockDatos,
      lastUpdated: cachedDate,
    });

    let resolveOps!: (value: OportunidadML[]) => void;
    let resolveDatos!: (value: DatosDataset) => void;

    vi.spyOn(sheetsService, 'fetchOportunidadesLive').mockImplementation(
      () =>
        new Promise<OportunidadML[]>((resolve) => {
          resolveOps = resolve;
        })
    );
    vi.spyOn(sheetsService, 'fetchDatosLive').mockImplementation(
      () =>
        new Promise<DatosDataset>((resolve) => {
          resolveDatos = resolve;
        })
    );

    render(
      <DataProvider>
        <TestConsumer />
      </DataProvider>
    );

    // Immediate hydration: loading=false, isRefreshing=true, cached counts already rendered
    expect(screen.getByTestId('loading').textContent).toBe('false');
    expect(screen.getByTestId('loading-datos').textContent).toBe('false');
    expect(screen.getByTestId('refreshing').textContent).toBe('true');
    expect(screen.getByTestId('op-count').textContent).toBe('1');
    expect(screen.getByTestId('lotes-count').textContent).toBe('2');
    expect(screen.getByTestId('last-updated').textContent).toBe('set');

    const freshOps: OportunidadML[] = [
      ...mockOportunidades,
      { ...mockOportunidades[0], id_registro: 'OP-2' },
    ];
    const freshDatos: DatosDataset = {
      ...mockDatos,
      lotes: [...mockDatos.lotes, { ...mockDatos.lotes[0], id_registro: 'LOTE-30' }],
    };

    await act(async () => {
      resolveOps(freshOps);
      resolveDatos(freshDatos);
    });

    await waitFor(() => {
      expect(screen.getByTestId('refreshing').textContent).toBe('false');
    });

    expect(screen.getByTestId('op-count').textContent).toBe('2');
    expect(screen.getByTestId('lotes-count').textContent).toBe('3');
    expect(readCache()?.oportunidades).toHaveLength(2);
    expect(readCache()?.datos.lotes).toHaveLength(3);
  });

  it('loads oportunidades progressively without blocking on slow Datos fetch', async () => {
    let resolveOps!: (value: OportunidadML[]) => void;
    let resolveDatos!: (value: DatosDataset) => void;

    vi.spyOn(sheetsService, 'fetchOportunidadesLive').mockImplementation(
      () =>
        new Promise<OportunidadML[]>((resolve) => {
          resolveOps = resolve;
        })
    );
    vi.spyOn(sheetsService, 'fetchDatosLive').mockImplementation(
      () =>
        new Promise<DatosDataset>((resolve) => {
          resolveDatos = resolve;
        })
    );

    render(
      <DataProvider>
        <TestConsumer />
      </DataProvider>
    );

    expect(screen.getByTestId('loading').textContent).toBe('true');
    expect(screen.getByTestId('loading-datos').textContent).toBe('true');

    await act(async () => {
      resolveOps(mockOportunidades);
    });

    // Oportunidades are ready immediately while Datos is still loading
    await waitFor(() => {
      expect(screen.getByTestId('loading').textContent).toBe('false');
    });
    expect(screen.getByTestId('op-count').textContent).toBe('1');
    expect(screen.getByTestId('lotes-count').textContent).toBe('0');
    expect(screen.getByTestId('loading-datos').textContent).toBe('true');

    await act(async () => {
      resolveDatos(mockDatos);
    });

    await waitFor(() => {
      expect(screen.getByTestId('loading-datos').textContent).toBe('false');
    });
    expect(screen.getByTestId('lotes-count').textContent).toBe('2');
  });
});
