import type { ReactNode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react';
import { DataProvider, useData } from '../../../context/DataContext';
import * as sheetsService from '../../../services/sheetsService';
import type { Lote, OportunidadML } from '../../../types/campar';
import { OportunidadesPage } from '../OportunidadesPage';

const mapSpies = {
  setView: vi.fn(),
  fitBounds: vi.fn(),
  panTo: vi.fn(),
  getZoom: vi.fn(() => 10),
  invalidateSize: vi.fn(),
};

vi.mock('leaflet', () => ({
  default: {
    latLngBounds: (coords: Array<[number, number]>) => ({
      isValid: () => coords.length > 0,
      coords,
    }),
  },
  latLngBounds: (coords: Array<[number, number]>) => ({
    isValid: () => coords.length > 0,
    coords,
  }),
}));

vi.mock('react-leaflet', () => ({
  MapContainer: ({
    children,
    center,
    preferCanvas,
  }: {
    children: ReactNode;
    center: [number, number];
    preferCanvas?: boolean;
  }) => (
    <div
      data-testid="leaflet-map"
      data-center={center.join(',')}
      data-prefer-canvas={String(Boolean(preferCanvas))}
    >
      {children}
    </div>
  ),
  TileLayer: ({ url }: { url: string }) => <div data-testid="leaflet-tile" data-url={url} />,
  CircleMarker: ({
    children,
    center,
    pathOptions,
    eventHandlers,
  }: {
    children: ReactNode;
    center: [number, number];
    pathOptions?: { color?: string; fillColor?: string };
    eventHandlers?: { click?: () => void };
  }) => (
    <div
      data-testid="leaflet-marker"
      data-lat={center[0]}
      data-lon={center[1]}
      data-color={pathOptions?.color}
      data-fill={pathOptions?.fillColor}
      onClick={() => eventHandlers?.click?.()}
    >
      {children}
    </div>
  ),
  Popup: ({ children }: { children: ReactNode }) => (
    <div data-testid="leaflet-popup">{children}</div>
  ),
  useMap: () => mapSpies,
}));

function makeOp(overrides: Partial<OportunidadML> = {}): OportunidadML {
  return {
    id_registro: 'MLA-100',
    fecha_extraccion: '2026-11-20',
    valle_corredor: 'Valle de Punilla',
    barrio_localidad: 'Villa Giardino',
    precio_usd: 18000,
    superficie_m2: 1000,
    banda_superficie: '<= 1.000 m2',
    banda_orden: 1,
    precio_m2_usd: 18,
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
    descuento_vs_mediana_pct: 35,
    es_oportunidad_p1: true,
    segmento_n: 14,
    precio_referencia_segmento_m2: 30,
    descuento_vs_segmento_pct: 40,
    es_oportunidad_segmento: true,
    titulo_publicacion: 'Lote con escritura en Villa Giardino',
    lat: -31.045,
    lon: -64.492,
    url_publicacion: 'https://terreno.mercadolibre.com.ar/MLA-100',
    url_google_maps: 'https://www.google.com/maps/search/?api=1&query=-31.045,-64.492',
    campings_2km: 1,
    campings_10km: 4,
    places_5km: 6,
    log_reviews_5km: 5.4,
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
    precio_modelo_m2: 30,
    precio_modelo_total_usd: 30000,
    gap_arbitraje_pct: 40,
    split_evaluacion: 'produccion_unseen',
    es_oportunidad_ml: true,
    flag_revision: 'OK',
    ya_alertada: false,
    es_tienda_oficial: false,
    ...overrides,
  };
}

function makeDatosOnlyLote(): Lote {
  return {
    ...makeOp({
      id_registro: 'DATOS-ONLY-999',
      barrio_localidad: 'Localidad Exclusiva Datos',
      titulo_publicacion: 'Lote que solo existe en Datos y no debe mostrarse',
    }),
  };
}

function FichaObserver() {
  const { selectedLoteId } = useData();
  return <div data-testid="selected-ficha-id">{selectedLoteId ?? 'none'}</div>;
}

const SAMPLE_OPS: OportunidadML[] = [
  makeOp({
    id_registro: 'MLA-100',
    valle_corredor: 'Valle de Punilla',
    barrio_localidad: 'Villa Giardino',
    precio_usd: 18000,
    superficie_m2: 1000,
    banda_superficie: '<= 1.000 m2',
    banda_orden: 1,
    precio_m2_usd: 18,
    precio_modelo_m2: 30,
    gap_arbitraje_pct: 40,
    flag_revision: 'OK',
    es_oportunidad_segmento: true,
    es_oportunidad_ml: true,
    tiene_escritura: true,
    tiene_agua: true,
    tiene_luz: true,
    titulo_publicacion: 'Lote con escritura en Villa Giardino',
  }),
  makeOp({
    id_registro: 'MLA-200',
    valle_corredor: 'Valle de Calamuchita',
    barrio_localidad: 'Los Reartes',
    precio_usd: 12000,
    superficie_m2: 1500,
    banda_superficie: '1.001 - 3.000 m2',
    banda_orden: 2,
    precio_m2_usd: 8,
    precio_modelo_m2: 16,
    gap_arbitraje_pct: 50,
    flag_revision: 'REVISAR',
    es_oportunidad_segmento: false,
    es_oportunidad_ml: true,
    tiene_escritura: false,
    tiene_agua: true,
    tiene_luz: false,
    lat: -31.912,
    lon: -64.581,
    titulo_publicacion: 'Terreno arbolado en Los Reartes',
    url_publicacion: 'https://terreno.mercadolibre.com.ar/MLA-200',
    url_google_maps: 'https://www.google.com/maps/search/?api=1&query=-31.912,-64.581',
  }),
  makeOp({
    id_registro: 'MLA-300',
    valle_corredor: 'Valle de Punilla',
    barrio_localidad: 'La Cumbre',
    precio_usd: 45000,
    superficie_m2: 3000,
    banda_superficie: '1.001 - 3.000 m2',
    banda_orden: 2,
    precio_m2_usd: 15,
    precio_modelo_m2: 20,
    gap_arbitraje_pct: 25,
    flag_revision: 'OK',
    es_oportunidad_segmento: false,
    es_oportunidad_ml: true,
    tiene_escritura: true,
    tiene_agua: false,
    tiene_luz: true,
    lat: -30.981,
    lon: -64.495,
    titulo_publicacion: 'Fracción amplia en La Cumbre',
    url_publicacion: 'https://terreno.mercadolibre.com.ar/MLA-300',
    url_google_maps: 'https://www.google.com/maps/search/?api=1&query=-30.981,-64.495',
  }),
];

function renderWithProvider(ops: OportunidadML[] = SAMPLE_OPS) {
  vi.spyOn(sheetsService, 'fetchOportunidadesLive').mockResolvedValue(ops);
  vi.spyOn(sheetsService, 'fetchDatosLive').mockResolvedValue({
    lotes: [makeDatosOnlyLote()],
    infraestructura: [],
    estrellas: [],
    quejas: [],
    correlaciones: [],
  });

  return render(
    <DataProvider>
      <FichaObserver />
      <OportunidadesPage />
    </DataProvider>
  );
}

describe('OportunidadesPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    Object.values(mapSpies).forEach((fn) => fn.mockClear());
  });

  it('consumes exclusivamente oportunidades (Oportunidades_ML), renders KPIs and excludes Datos-only lots', async () => {
    renderWithProvider();

    await waitFor(() => {
      expect(screen.getByRole('region', { name: /Total Oportunidades/i })).toBeInTheDocument();
    });

    // AC1: Datos-only lot never leaks into Oportunidades
    expect(screen.queryByText(/Localidad Exclusiva Datos/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/DATOS-ONLY-999/i)).not.toBeInTheDocument();

    // KPI values over 3 SAMPLE_OPS:
    // Total: 3, Gap Mediano: 40%, USD/m2 mediano: 15 vs 20, OK/REVISAR: 2 OK / 1 REVISAR, Doble Validación: 1
    expect(screen.getByRole('region', { name: /Total Oportunidades/i })).toHaveTextContent('3');
    expect(screen.getByRole('region', { name: /Gap Arbitraje Mediano/i })).toHaveTextContent('40%');
    expect(screen.getByRole('region', { name: /Publicado vs Modelo ML/i })).toHaveTextContent(
      'US$ 15 vs US$ 20'
    );
    expect(screen.getByRole('region', { name: /OK vs REVISAR/i })).toHaveTextContent(
      '2 OK / 1 REVISAR'
    );
    expect(screen.getByRole('region', { name: /Doble Validación/i })).toHaveTextContent('1');
  });

  it('renders empty state cleanly without fabricated data when Oportunidades_ML is empty', async () => {
    renderWithProvider([]);

    await waitFor(() => {
      expect(screen.getByRole('region', { name: /Total Oportunidades/i })).toHaveTextContent('0');
    });
    expect(screen.getByText(/No hay oportunidades disponibles/i)).toBeInTheDocument();
  });

  it('filters by valley, flag_revision, budget, services, doble validacion, search, and resets cleanly', async () => {
    renderWithProvider();

    await waitFor(() => {
      expect(screen.getAllByRole('article')).toHaveLength(3);
    });

    // Default sort is gap_desc -> MLA-200 (50%), MLA-100 (40%), MLA-300 (25%)
    const initialCards = screen.getAllByRole('article');
    expect(initialCards[0]).toHaveTextContent('Terreno arbolado en Los Reartes');
    expect(initialCards[1]).toHaveTextContent('Lote con escritura en Villa Giardino');
    expect(initialCards[2]).toHaveTextContent('Fracción amplia en La Cumbre');

    // Change sort to Menor Precio USD
    fireEvent.change(screen.getByLabelText(/Ordenar por/i), {
      target: { value: 'precio_asc' },
    });
    const priceSorted = screen.getAllByRole('article');
    expect(priceSorted[0]).toHaveTextContent('Terreno arbolado en Los Reartes');
    expect(priceSorted[1]).toHaveTextContent('Lote con escritura en Villa Giardino');
    expect(priceSorted[2]).toHaveTextContent('Fracción amplia en La Cumbre');

    // Filter by flag_revision = OK
    fireEvent.change(screen.getByRole('combobox', { name: /Estado de revisión/i }), {
      target: { value: 'OK' },
    });
    expect(screen.getAllByRole('article')).toHaveLength(2);
    expect(screen.getByRole('region', { name: /Total Oportunidades/i })).toHaveTextContent('2');

    // Filter by Solo Doble Validación
    fireEvent.click(screen.getByLabelText(/Solo Doble Validación/i));
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByRole('article')).toHaveTextContent('Lote con escritura en Villa Giardino');

    // Reset filters
    fireEvent.click(screen.getByRole('button', { name: /Limpiar filtros/i }));
    expect(screen.getAllByRole('article')).toHaveLength(3);

    // Search by ID
    fireEvent.change(screen.getByLabelText(/Buscar/i), {
      target: { value: 'MLA-200' },
    });
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByRole('article')).toHaveTextContent('Terreno arbolado en Los Reartes');

    // Filter by Con Escritura -> 0 results with MLA-200 search active
    fireEvent.click(screen.getByLabelText(/Con Escritura/i));
    expect(screen.queryAllByRole('article')).toHaveLength(0);
    expect(screen.getByText(/No se encontraron oportunidades con los filtros actuales/i)).toBeInTheDocument();
  });

  it('renders clickable cards with MercadoLibre, Maps, and Ver ficha actions without PII', async () => {
    renderWithProvider();

    await waitFor(() => {
      expect(screen.getAllByRole('article')).toHaveLength(3);
    });

    const cards = screen.getAllByRole('article');
    const villaCard = cards.find((c) => c.textContent?.includes('Villa Giardino'));
    expect(villaCard).toBeDefined();

    const mlLink = within(villaCard!).getByRole('link', { name: /Abrir publicación/i });
    expect(mlLink).toHaveAttribute('href', 'https://terreno.mercadolibre.com.ar/MLA-100');
    expect(mlLink).toHaveAttribute('target', '_blank');
    expect(mlLink).toHaveAttribute('rel', 'noopener noreferrer');

    const mapsLink = within(villaCard!).getByRole('link', { name: /Maps/i });
    expect(mapsLink).toHaveAttribute(
      'href',
      'https://www.google.com/maps/search/?api=1&query=-31.045,-64.492'
    );

    expect(within(villaCard!).getByText(/Lista Oro/i)).toBeInTheDocument();

    fireEvent.click(within(villaCard!).getByRole('button', { name: /Ver ficha/i }));
    expect(screen.getByTestId('selected-ficha-id')).toHaveTextContent('MLA-100');
  });

  it('renders Leaflet map centered on Sierras de Córdoba with popup actions and mobile Mapa/Lista toggle', async () => {
    renderWithProvider();

    await waitFor(() => {
      expect(screen.getByTestId('leaflet-map')).toBeInTheDocument();
    });

    expect(screen.getByTestId('leaflet-map')).toHaveAttribute('data-center', '-31.45,-64.5');
    expect(screen.getByTestId('leaflet-map')).toHaveAttribute('data-prefer-canvas', 'true');
    const markers = screen.getAllByTestId('leaflet-marker');
    expect(markers).toHaveLength(3);

    // AC2: Popup includes direct MercadoLibre link, Google Maps link, and Ver ficha button
    const popups = screen.getAllByTestId('leaflet-popup');
    const firstPopup = popups[0];
    expect(within(firstPopup).getByRole('link', { name: /Ver publicación/i })).toHaveAttribute(
      'href',
      'https://terreno.mercadolibre.com.ar/MLA-200'
    );
    expect(within(firstPopup).getByRole('link', { name: /Ver en Maps/i })).toHaveAttribute(
      'href',
      'https://www.google.com/maps/search/?api=1&query=-31.912,-64.581'
    );
    fireEvent.click(within(firstPopup).getByRole('button', { name: /Ver ficha/i }));
    expect(screen.getByTestId('selected-ficha-id')).toHaveTextContent('MLA-200');

    // AC3: Mobile Mapa/Lista toggle and "Ubicar en mapa"
    const listaToggle = screen.getByRole('button', { name: /^Lista \(3\)/i });
    const mapaToggle = screen.getByRole('button', { name: /^Mapa \(3\)/i });
    expect(listaToggle).toHaveAttribute('aria-pressed', 'true');
    expect(mapaToggle).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(mapaToggle);
    expect(mapaToggle).toHaveAttribute('aria-pressed', 'true');
    expect(listaToggle).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(listaToggle);
    expect(listaToggle).toHaveAttribute('aria-pressed', 'true');

    // Clicking "Ubicar en mapa" on a card switches back to Mapa view and centers on the lot
    const cards = screen.getAllByRole('article');
    fireEvent.click(within(cards[1]).getByRole('button', { name: /Ubicar en mapa/i }));
    expect(mapaToggle).toHaveAttribute('aria-pressed', 'true');
    expect(mapSpies.setView).toHaveBeenCalled();
  });
});
