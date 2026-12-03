import type { ReactNode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { DataProvider, useData } from '../../context/DataContext';
import * as sheetsService from '../../services/sheetsService';
import type { Lote, OportunidadML } from '../../types/campar';
import { FichaLoteContent } from '../FichaLoteContent';
import { FichaLoteModal } from '../FichaLoteModal';

vi.mock('leaflet', () => ({
  default: {
    latLngBounds: (coords: Array<[number, number]>) => ({
      isValid: () => coords.length > 0,
      coords,
    }),
  },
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
      data-testid="mini-leaflet-map"
      data-center={center.join(',')}
      data-prefer-canvas={String(Boolean(preferCanvas))}
    >
      {children}
    </div>
  ),
  TileLayer: ({ url }: { url: string }) => <div data-testid="leaflet-tile" data-url={url} />,
  CircleMarker: ({
    center,
    pathOptions,
  }: {
    center: [number, number];
    pathOptions?: { fillOpacity?: number; fillColor?: string };
  }) => (
    <div
      data-testid="mini-leaflet-marker"
      data-lat={center[0]}
      data-lon={center[1]}
      data-fill={pathOptions?.fillColor}
    />
  ),
  useMap: () => ({
    setView: vi.fn(),
    invalidateSize: vi.fn(),
  }),
}));

function makeLote(overrides: Partial<Lote> = {}): Lote {
  return {
    id_registro: 'MLA-500',
    fecha_extraccion: '2026-11-28',
    valle_corredor: 'Valle de Calamuchita',
    barrio_localidad: 'Santa Rosa de Calamuchita',
    precio_usd: 22000,
    superficie_m2: 1100,
    banda_superficie: '1.001-2.500 m2',
    banda_orden: 2,
    precio_m2_usd: 20,
    score_servicios: 4,
    tiene_agua: true,
    tiene_luz: true,
    tiene_escritura: true,
    tiene_arboleda: true,
    tiene_rio: false,
    tiene_servicios: true,
    pendiente_media_grados: 8.5,
    ndvi_sombra_verano: 0.72,
    distancia_rio_m: 450,
    riesgo_ambiental: 'BAJO',
    riesgo_orden: 1,
    campings_5km: 4,
    distancia_camping_min_km: 1.2,
    nps_proxy_zona: 64.5,
    precio_referencia_zona_m2: 31,
    descuento_vs_mediana_pct: 35.5,
    es_oportunidad_p1: true,
    segmento_n: 26,
    precio_referencia_segmento_m2: 30,
    descuento_vs_segmento_pct: 33.3,
    es_oportunidad_segmento: true,
    titulo_publicacion: 'Lote arbolado en Santa Rosa con escritura',
    lat: -32.067,
    lon: -64.538,
    url_publicacion: 'https://articulo.mercadolibre.com.ar/MLA-500',
    url_google_maps: 'https://maps.google.com/?q=-32.067,-64.538',
    ...overrides,
  };
}

function makeOportunidad(overrides: Partial<OportunidadML> = {}): OportunidadML {
  return {
    ...makeLote(),
    campings_2km: 1,
    campings_10km: 7,
    places_5km: 12,
    log_reviews_5km: 3.1,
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
    precio_modelo_m2: 34.5,
    precio_modelo_total_usd: 37950,
    gap_arbitraje_pct: 42.1,
    split_evaluacion: 'test',
    es_oportunidad_ml: true,
    flag_revision: 'OK',
    ya_alertada: false,
    es_tienda_oficial: false,
    ...overrides,
  };
}

describe('FichaLoteContent & FichaLoteModal', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders valuation comparison, badges, infrastructure checklist, biophysical metrics, mini map, and safe links', () => {
    const lote = makeLote();
    const oportunidad = makeOportunidad();

    render(<FichaLoteContent lote={lote} oportunidad={oportunidad} isDobleValidacion />);

    expect(screen.getByText('Lote arbolado en Santa Rosa con escritura')).toBeInTheDocument();
    expect(screen.getByText(/ID: MLA-500/)).toBeInTheDocument();
    expect(screen.getByText(/Santa Rosa de Calamuchita/)).toBeInTheDocument();
    expect(screen.getByText(/Valle de Calamuchita/)).toBeInTheDocument();

    // Badges
    expect(screen.getByLabelText(/Riesgo ambiental: BAJO/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Estado de revisión: OK/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Doble validación: Lista Oro/i)).toBeInTheDocument();

    // Valuation comparison: published vs segment median vs ML fair value
    expect(screen.getByText(/US\$ 20\/m²/)).toBeInTheDocument();
    expect(screen.getByText(/US\$ 30\/m²/)).toBeInTheDocument();
    expect(screen.getByText(/US\$ 34,5\/m²/)).toBeInTheDocument();
    expect(screen.getByText(/\+42,1%/)).toBeInTheDocument();

    // Infrastructure checklist
    expect(screen.getByText('Agua')).toBeInTheDocument();
    expect(screen.getByText('Luz')).toBeInTheDocument();
    expect(screen.getByText('Escritura')).toBeInTheDocument();
    expect(screen.getByText('Arboleda')).toBeInTheDocument();
    expect(screen.getByText('Río')).toBeInTheDocument();

    // Biophysical metrics
    expect(screen.getByText('8,5°')).toBeInTheDocument();
    expect(screen.getByText('0,72')).toBeInTheDocument();
    expect(screen.getByText('1,2 km')).toBeInTheDocument();
    expect(screen.getByText('64,5')).toBeInTheDocument();

    // Mini map centered on lot coordinates and using Canvas renderer
    const miniMap = screen.getByTestId('mini-leaflet-map');
    expect(miniMap).toHaveAttribute('data-center', '-32.067,-64.538');
    expect(miniMap).toHaveAttribute('data-prefer-canvas', 'true');

    // Safe links
    const pubLink = screen.getByRole('link', { name: /Ver publicación/i });
    expect(pubLink).toHaveAttribute('href', 'https://articulo.mercadolibre.com.ar/MLA-500');
    expect(pubLink).toHaveAttribute('target', '_blank');
    expect(pubLink).toHaveAttribute('rel', 'noopener noreferrer');

    const mapsLink = screen.getByRole('link', { name: /Ver en Google Maps/i });
    expect(mapsLink).toHaveAttribute('href', 'https://maps.google.com/?q=-32.067,-64.538');
    expect(mapsLink).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('handles lots outside Oportunidades_ML, missing coordinates, and unsafe URLs safely', () => {
    const lote = makeLote({
      id_registro: 'DAT-900',
      lat: null,
      lon: null,
      url_publicacion: 'javascript:alert(1)',
      url_google_maps: null,
    });

    render(<FichaLoteContent lote={lote} />);

    expect(screen.getByText(/No incluido en Oportunidades_ML/i)).toBeInTheDocument();
    expect(screen.getByText(/Sin coordenadas geográficas disponibles/i)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Ver publicación/i })).not.toBeInTheDocument();
    expect(screen.getByText(/Publicación no disponible/i)).toBeInTheDocument();
    expect(screen.getByText(/Google Maps no disponible/i)).toBeInTheDocument();
  });

  it('opens FichaLoteModal from DataContext and closes via button or Escape key', async () => {
    const lote = makeLote({ id_registro: 'MLA-777' });
    const oportunidad = makeOportunidad({ id_registro: 'MLA-777' });

    vi.spyOn(sheetsService, 'fetchOportunidadesLive').mockResolvedValue([oportunidad]);
    vi.spyOn(sheetsService, 'fetchDatosLive').mockResolvedValue({
      lotes: [lote],
      infraestructura: [],
      estrellas: [],
      quejas: [],
      correlaciones: [],
    });

    function Trigger() {
      const { openFicha } = useData();
      return (
        <button type="button" onClick={() => openFicha('MLA-777')}>
          Abrir ficha
        </button>
      );
    }

    render(
      <DataProvider>
        <Trigger />
        <FichaLoteModal />
      </DataProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Abrir ficha/i })).toBeInTheDocument();
    });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Abrir ficha/i }));

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
    expect(screen.getByText(/ID: MLA-777/)).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Abrir ficha/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Cerrar ficha de lote/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
