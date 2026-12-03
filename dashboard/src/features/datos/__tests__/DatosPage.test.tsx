import type { ReactNode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { DataProvider } from '../../../context/DataContext';
import * as sheetsService from '../../../services/sheetsService';
import type { Lote } from '../../../types/campar';
import { DatosPage } from '../DatosPage';

vi.mock('leaflet', () => ({
  default: {
    latLngBounds: (coords: Array<[number, number]>) => ({
      isValid: () => coords.length > 0,
      coords,
    }),
  },
}));

vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }: { children: ReactNode }) => (
    <div data-testid="leaflet-map">{children}</div>
  ),
  TileLayer: () => <div data-testid="leaflet-tile" />,
  CircleMarker: ({ children }: { children: ReactNode }) => (
    <div data-testid="leaflet-marker">{children}</div>
  ),
  Popup: ({ children }: { children: ReactNode }) => (
    <div data-testid="leaflet-popup">{children}</div>
  ),
  useMap: () => ({
    setView: vi.fn(),
    fitBounds: vi.fn(),
    invalidateSize: vi.fn(),
  }),
}));

vi.mock('recharts', async () => {
  const actual = await vi.importActual<typeof import('recharts')>('recharts');
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: ReactNode }) => (
      <div style={{ width: 400, height: 280 }}>{children}</div>
    ),
    BarChart: () => <div data-testid="mock-barchart" />,
  };
});

function makeLote(overrides: Partial<Lote> = {}): Lote {
  return {
    id_registro: 'LOT-A',
    fecha_extraccion: '2026-11-28',
    valle_corredor: 'Valle de Punilla',
    barrio_localidad: 'Villa Giardino',
    precio_usd: 20000,
    superficie_m2: 1000,
    banda_superficie: '<= 1.000 m2',
    banda_orden: 1,
    precio_m2_usd: 20,
    score_servicios: 3,
    tiene_agua: true,
    tiene_luz: true,
    tiene_escritura: true,
    tiene_arboleda: true,
    tiene_rio: false,
    tiene_servicios: true,
    pendiente_media_grados: 6,
    ndvi_sombra_verano: 0.65,
    distancia_rio_m: 300,
    riesgo_ambiental: 'BAJO',
    riesgo_orden: 1,
    campings_5km: 3,
    distancia_camping_min_km: 1.4,
    nps_proxy_zona: 48,
    precio_referencia_zona_m2: 28,
    descuento_vs_mediana_pct: 28.5,
    es_oportunidad_p1: true,
    segmento_n: 25,
    precio_referencia_segmento_m2: 28,
    descuento_vs_segmento_pct: 28.5,
    es_oportunidad_segmento: true,
    titulo_publicacion: 'Lote en Villa Giardino',
    lat: -31.04,
    lon: -64.49,
    url_publicacion: 'https://articulo.mercadolibre.com.ar/LOT-A',
    url_google_maps: 'https://maps.google.com/?q=-31.04,-64.49',
    ...overrides,
  };
}

describe('DatosPage, GlobalFiltersBar & FichaView', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders 5 sub-tabs, filters exclusively lotes via GlobalFiltersBar, and switches to FichaView', async () => {
    const lotes: Lote[] = [
      makeLote({
        id_registro: 'LOT-PUN-1',
        valle_corredor: 'Valle de Punilla',
        barrio_localidad: 'Villa Giardino',
        riesgo_ambiental: 'BAJO',
        riesgo_orden: 1,
        precio_usd: 15000,
        precio_m2_usd: 15,
        banda_superficie: '<= 1.000 m2',
        banda_orden: 1,
        es_oportunidad_segmento: true,
        titulo_publicacion: 'Terreno céntrico Giardino',
      }),
      makeLote({
        id_registro: 'LOT-CAL-2',
        valle_corredor: 'Valle de Calamuchita',
        barrio_localidad: 'Villa General Belgrano',
        riesgo_ambiental: 'ALTO',
        riesgo_orden: 3,
        precio_usd: 45000,
        superficie_m2: 3000,
        precio_m2_usd: 15,
        banda_superficie: '2.501-5.000 m2',
        banda_orden: 3,
        es_oportunidad_segmento: false,
        titulo_publicacion: 'Lote amplio en Calamuchita',
      }),
    ];

    vi.spyOn(sheetsService, 'fetchOportunidadesLive').mockResolvedValue([]);
    vi.spyOn(sheetsService, 'fetchDatosLive').mockResolvedValue({
      lotes,
      infraestructura: [
        {
          id_registro: 'INFRA-1',
          tipo_tabla: 'infraestructura_lote',
          titulo: 'Agua',
          metrica_nombre: 'Agua',
          metrica_cantidad: 400,
          metrica_porcentaje: 45,
        },
      ],
      estrellas: [],
      quejas: [],
      correlaciones: [],
    });

    render(
      <DataProvider>
        <DatosPage />
      </DataProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /Datos EDA/i })).toBeInTheDocument();
    });

    // 5 sub-tabs
    const tablist = screen.getByRole('tablist', { name: /Vistas analíticas de Datos EDA/i });
    const tabs = within(tablist).getAllByRole('tab');
    expect(tabs).toHaveLength(5);
    expect(tabs.map((t) => t.textContent?.trim())).toEqual([
      'Panorama',
      'Precio y Oportunidad',
      'Riesgo y Servicios',
      'Demanda y EDA',
      'Ficha de Lote',
    ]);

    // Riesgo select order: Todos, BAJO, MEDIO, ALTO
    const riesgoSelect = screen.getByRole('combobox', {
      name: /^Riesgo ambiental$/i,
    }) as HTMLSelectElement;
    expect(Array.from(riesgoSelect.options).map((o) => o.value)).toEqual([
      'Todos',
      'BAJO',
      'MEDIO',
      'ALTO',
    ]);

    // Initial count = 2 lotes (never mixes INFRA-1)
    const evalCard = await screen.findByRole('region', { name: 'Lotes Válidos Evaluados' });
    expect(within(evalCard).getByText('2')).toBeInTheDocument();

    // Filter by riesgo ALTO -> 1 lot
    fireEvent.change(riesgoSelect, { target: { value: 'ALTO' } });
    expect(within(evalCard).getByText('1')).toBeInTheDocument();

    // Reset filters -> back to 2
    fireEvent.click(screen.getByRole('button', { name: /Limpiar filtros/i }));
    expect(within(evalCard).getByText('2')).toBeInTheDocument();

    // Toggle solo oportunidades segmento -> 1 lot
    fireEvent.click(screen.getByLabelText(/Solo oportunidades del segmento/i));
    expect(within(evalCard).getByText('1')).toBeInTheDocument();

    // Switch to Precio y Oportunidad tab -> renders PrecioOportunidadView
    fireEvent.click(within(tablist).getByRole('tab', { name: /Precio y Oportunidad/i }));
    expect(
      await screen.findByRole('heading', { name: /Top Oportunidades para Visitar Primero/i })
    ).toBeInTheDocument();

    // Switch to Riesgo y Servicios tab -> renders RiesgoServiciosView
    fireEvent.click(within(tablist).getByRole('tab', { name: /Riesgo y Servicios/i }));
    expect(
      await screen.findByRole('heading', {
        name: /Distribución de Riesgo Ambiental por Localidad/i,
      })
    ).toBeInTheDocument();

    // Switch to Ficha de Lote tab (FichaView) and search by ID
    fireEvent.click(within(tablist).getByRole('tab', { name: /Ficha de Lote/i }));
    const searchInput = screen.getByLabelText(/Buscar por ID de registro/i);
    fireEvent.change(searchInput, { target: { value: 'LOT-CAL-2' } });

    expect(screen.getByText('Lote amplio en Calamuchita')).toBeInTheDocument();
    expect(screen.getByText(/ID: LOT-CAL-2/)).toBeInTheDocument();
  });
});
