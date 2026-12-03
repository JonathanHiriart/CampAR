import type { ReactNode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react';
import App from '../App';
import { getDatosCsvUrl, getOportunidadesCsvUrl } from '../services/sheetsService';

vi.mock('leaflet', () => ({
  default: {
    divIcon: () => ({}),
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
  Marker: ({ children }: { children: ReactNode }) => (
    <div data-testid="leaflet-marker">{children}</div>
  ),
  CircleMarker: ({ children }: { children: ReactNode }) => (
    <div data-testid="leaflet-circle-marker">{children}</div>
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
      <div style={{ width: 520, height: 320 }}>{children}</div>
    ),
    BarChart: ({ children }: { children: ReactNode }) => (
      <div data-testid="mock-barchart">{children}</div>
    ),
    Bar: ({ dataKey }: { dataKey?: string }) => <div data-testid={`bar-${dataKey}`} />,
    ScatterChart: ({ children }: { children: ReactNode }) => (
      <div data-testid="mock-scatterchart">{children}</div>
    ),
    Scatter: ({ name }: { name?: string }) => <div data-testid={`scatter-${name ?? 's'}`} />,
    ReferenceLine: ({ x, y }: { x?: number; y?: number }) => (
      <div data-testid="reference-line" data-x={x} data-y={y} />
    ),
    XAxis: () => null,
    YAxis: () => null,
    ZAxis: () => null,
    CartesianGrid: () => null,
    Tooltip: () => null,
    Legend: () => null,
  };
});

const CSV_OPORTUNIDADES = `"id_registro","fecha_extraccion","valle_corredor","barrio_localidad","precio_usd","superficie_m2","banda_superficie","banda_orden","precio_m2_usd","score_servicios","tiene_agua","tiene_luz","tiene_escritura","tiene_arboleda","tiene_rio","tiene_servicios","pendiente_media_grados","ndvi_sombra_verano","distancia_rio_m","riesgo_ambiental","riesgo_orden","campings_5km","distancia_camping_min_km","nps_proxy_zona","precio_referencia_zona_m2","descuento_vs_mediana_pct","es_oportunidad_p1","segmento_n","precio_referencia_segmento_m2","descuento_vs_segmento_pct","es_oportunidad_segmento","titulo_publicacion","lat_eff","lon_eff","coordenadas_gmaps","url_publicacion","url_google_maps","campings_2km","campings_10km","places_5km","log_reviews_5km","kw_lago_dique","kw_barrio_privado","kw_ruta_asfalto","kw_construido","kw_financiacion","kw_esquina","kw_vista","kw_loteo","kw_gas","kw_alambrado","precio_modelo_m2","precio_modelo_total_usd","gap_arbitraje_pct","split_evaluacion","es_oportunidad_ml","flag_revision","ya_alertada","es_tienda_oficial","vendedor","telefono"
"OP-ONLY-1","2026-11-28","Valle de Punilla","Villa Giardino","12000","1000","<= 1.000 m2","1","12","3","1","1","1","1","0","1","5.2","0.71","280","BAJO","1","4","1.5","52","20","40","TRUE","24","20","40","TRUE","Oportunidad Exclusiva ML Giardino","-31.05","-64.48","-31.05,-64.48","https://terreno.mercadolibre.com.ar/OP-ONLY-1","https://www.google.com/maps/search/?api=1&query=-31.05,-64.48","2","6","10","7.5","0","0","1","0","0","0","1","0","0","0","22.5","22500","46.7","produccion","TRUE","OK","FALSE","FALSE","Vendedor Secreto PII","3519998888"
"OP-XSS-2","2026-11-28","Valle de Calamuchita","Los Reartes","18000","1200","1.001 - 3.000 m2","2","15","2","1","1","0","0","1","1","7.1","0.64","140","MEDIO","2","3","2.1","38","22","31.8","TRUE","19","22","31.8","TRUE","Oportunidad Link Inseguro","-31.91","-64.58","-31.91,-64.58","javascript:alert('xss')","data:text/html,malicioso","1","5","8","6.2","0","0","0","0","0","0","0","0","0","0","24","28800","37.5","produccion","TRUE","REVISAR","FALSE","FALSE","Inmobiliaria Fantasma PII","+549351777666"`;

const CSV_DATOS = `"tipo_tabla","id_registro","fecha_extraccion","valle_corredor","barrio_localidad","precio_usd","superficie_m2","banda_superficie","banda_orden","precio_m2_usd","score_servicios","tiene_agua","tiene_luz","tiene_escritura","tiene_arboleda","tiene_rio","tiene_servicios","pendiente_media_grados","ndvi_sombra_verano","distancia_rio_m","riesgo_ambiental","riesgo_orden","campings_5km","distancia_camping_min_km","nps_proxy_zona","precio_referencia_zona_m2","descuento_vs_mediana_pct","es_oportunidad_p1","segmento_n","precio_referencia_segmento_m2","descuento_vs_segmento_pct","es_oportunidad_segmento","titulo_publicacion","lat_eff","lon_eff","coordenadas_gmaps","url_publicacion","url_google_maps","metrica_nombre","metrica_cantidad","metrica_porcentaje","eda_pearson_m2","eda_spearman_m2","telefono","vendedor_nombre"
"lote","DATOS-ONLY-1","2026-11-28","Valle de Punilla","Capilla del Monte","16000","1000","<= 1.000 m2","1","16","3","1","1","1","1","0","1","5.0","0.75","250","BAJO","1","4","1.1","62","22","27.3","TRUE","25","22","27.3","TRUE","Lote Exclusivo Datos Capilla","-30.85","-64.52","-30.85,-64.52","https://terreno.mercadolibre.com.ar/DATOS-ONLY-1","https://www.google.com/maps/search/?api=1&query=-30.85,-64.52","","","","","","+549351111222","Maria Secreta PII"
"lote","DATOS-ONLY-2","2026-11-28","Valle de Calamuchita","Santa Rosa de Calamuchita","45000","1500","1.001 - 3.000 m2","2","30","2","1","1","0","0","1","1","10.0","0.52","300","MEDIO","2","2","2.4","34","28","-7.1","FALSE","20","28","-7.1","FALSE","Lote Exclusivo Datos Santa Rosa","-32.06","-64.53","-32.06,-64.53","javascript:void(0)","vbscript:msgbox(1)","","","","","","+549351333444","Carlos Oculto PII"
"lote","DATOS-ONLY-3","2026-11-28","Valle de Punilla","Cosquín","120000","1200","1.001 - 3.000 m2","2","100","1","0","1","0","0","0","0","15.0","0.38","850","ALTO","3","1","4.5","18","45","-122","FALSE","12","45","-122","FALSE","Lote Exclusivo Datos Cosquin","-31.24","-64.46","-31.24,-64.46","https://terreno.mercadolibre.com.ar/DATOS-ONLY-3","https://www.google.com/maps/search/?api=1&query=-31.24,-64.46","","","","","","+549351555666","Pedro Privado PII"
"infraestructura_lote","INFRA-1","","Todos","Sierras de Córdoba","","","","","","","","","","","","","","","","","","","","","","","FALSE","","","","FALSE","Agua corriente / red","","","","","","Agua corriente / red","555","62.1","","","","",""
"voz_turista_estrellas","STAR-5","","Todos","Sierras de Córdoba","","","","","","","","","","","","","","","","","","","","","","","FALSE","","","","FALSE","5 estrellas","","","","","","5_estrellas","1285","73.3","","","","",""
"topico_queja_gmaps","QUEJA-1","","Todos","Sierras de Córdoba","","","","","","","","","","","","","","","","","","","","","","","FALSE","","","","FALSE","br, atencion, dia, mala, rio","","","","","","Cluster #1: br, atencion, dia, mala, rio","469","75.0","","","","",""
"eda_correlacion","EDA-1","","Todos","Sierras de Córdoba","","","","","","","","","","","","","","","","","","","","","","","FALSE","","","","FALSE","Correlación","","","","","","superficie_m2","894","","-0.31","-0.65","",""`;

describe('CampAR Dashboard Integration & Ley 25.326 Privacy Audit', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    const oportunidadesBase = getOportunidadesCsvUrl(false);
    const datosBase = getDatosCsvUrl(false);

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith(oportunidadesBase)) {
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          text: async () => CSV_OPORTUNIDADES,
        } as Response;
      }
      if (url.startsWith(datosBase)) {
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          text: async () => CSV_DATOS,
        } as Response;
      }
      throw new Error(`Unexpected URL in test: ${url}`);
    });
  });

  it('strictly separates Oportunidades vs Datos EDA, strips all PII, rejects unsafe URLs, and keeps DemandaEdaView global charts immune to locality filters', async () => {
    const { container } = render(<App />);

    // 1. Wait for Oportunidades to load cleanly
    await waitFor(() => {
      expect(screen.getAllByText('Oportunidad Exclusiva ML Giardino').length).toBeGreaterThanOrEqual(1);
    });

    // Oportunidades only shows Oportunidades_ML records (never Datos-only lots)
    expect(screen.getAllByText('Oportunidad Link Inseguro').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('Lote Exclusivo Datos Capilla')).not.toBeInTheDocument();

    // Privacy audit on Oportunidades: zero PII rendered
    for (const pii of [
      'Vendedor Secreto PII',
      '3519998888',
      'Inmobiliaria Fantasma PII',
      '+549351777666',
    ]) {
      expect(document.body.textContent).not.toContain(pii);
    }

    // Safe links audit on Oportunidades: valid https links have rel="noopener noreferrer", unsafe schemes omitted
    const validLink = screen.getByRole('link', {
      name: /Abrir publicación de Oportunidad Exclusiva ML Giardino/i,
    });
    expect(validLink).toHaveAttribute('href', 'https://terreno.mercadolibre.com.ar/OP-ONLY-1');
    expect(validLink).toHaveAttribute('target', '_blank');
    expect(validLink).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getAllByText('Sin publicación').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Sin Maps').length).toBeGreaterThanOrEqual(1);

    const allAnchorsOportunidades = Array.from(container.querySelectorAll('a'));
    for (const anchor of allAnchorsOportunidades) {
      const href = anchor.getAttribute('href') ?? '';
      expect(href).toMatch(/^https?:\/\//);
    }

    // 2. Switch cleanly to Datos EDA
    const desktopNav = screen.getByRole('navigation', { name: /Navegación principal/i });
    fireEvent.click(within(desktopNav).getByRole('button', { name: /Datos EDA/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /Datos EDA/i })).toBeInTheDocument();
    });

    // Datos EDA counts strictly tipo_tabla === 'lote' (3 lots, never Oportunidades-only or summary rows)
    const evalCard = await screen.findByRole('region', { name: 'Lotes Válidos Evaluados' });
    expect(within(evalCard).getByText('3')).toBeInTheDocument();
    expect(screen.queryByText('Oportunidad Exclusiva ML Giardino')).not.toBeInTheDocument();

    // Open Ficha Modal on a Datos lot and verify zero PII & safe links inside modal
    fireEvent.click(within(screen.getByRole('tablist')).getByRole('tab', { name: /Ficha de Lote/i }));
    fireEvent.change(screen.getByLabelText(/Buscar por ID de registro/i), {
      target: { value: 'DATOS-ONLY-2' },
    });
    expect(screen.getByText('Lote Exclusivo Datos Santa Rosa')).toBeInTheDocument();
    for (const pii of ['Maria Secreta PII', '+549351111222', 'Carlos Oculto PII', '+549351333444', 'Pedro Privado PII']) {
      expect(document.body.textContent).not.toContain(pii);
    }
    const allAnchorsFicha = Array.from(container.querySelectorAll('a'));
    for (const anchor of allAnchorsFicha) {
      expect(anchor.getAttribute('href') ?? '').toMatch(/^https?:\/\//);
    }

    // 3. Switch to Demanda y EDA and verify global scope banner + 3 global charts immune to locality filter
    fireEvent.click(within(screen.getByRole('tablist')).getByRole('tab', { name: /Demanda y EDA/i }));

    expect(
      await screen.findByText(
        /Las estrellas, tópicos de queja y porcentajes globales aplican a nivel Sierras de Córdoba y no cambian con los filtros de localidad\./i
      )
    ).toBeInTheDocument();

    const starsSection = screen.getByRole('region', {
      name: /Distribución de Estrellas Google Maps/i,
    });
    const quejasSection = screen.getByRole('region', {
      name: /Top Quejas de Turistas/i,
    });
    const infraSection = screen.getByRole('region', {
      name: /Infraestructura Real Declarada/i,
    });

    expect(within(starsSection).getByText(/73,3%/)).toBeInTheDocument();
    expect(within(quejasSection).getByText('Cluster #1: atencion, dia, mala, rio')).toBeInTheDocument();
    expect(within(infraSection).getByText(/62,1%/)).toBeInTheDocument();

    // Filter locally by Localidad = Capilla del Monte -> quadrant localizes to 1 locality,
    // while the 3 global charts remain populated and unchanged.
    const localidadSelect = screen.getByRole('combobox', { name: /^Localidad$/i });
    fireEvent.change(localidadSelect, { target: { value: 'Capilla del Monte' } });

    expect(screen.getByText(/1 localidades filtradas/i)).toBeInTheDocument();
    expect(within(starsSection).getByText(/73,3%/)).toBeInTheDocument();
    expect(within(quejasSection).getByText('Cluster #1: atencion, dia, mala, rio')).toBeInTheDocument();
    expect(within(infraSection).getByText(/62,1%/)).toBeInTheDocument();

    // 4. Alternate cleanly back to Oportunidades
    fireEvent.click(within(desktopNav).getByRole('button', { name: /Oportunidades/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /Oportunidades/i })).toBeInTheDocument();
    });
    expect(screen.getAllByText('Oportunidad Exclusiva ML Giardino').length).toBeGreaterThanOrEqual(1);
  });
});
