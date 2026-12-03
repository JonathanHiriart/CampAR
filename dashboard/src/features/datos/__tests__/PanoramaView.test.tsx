import type { ReactNode } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import type { Lote } from '../../../types/campar';
import { PanoramaView } from '../PanoramaView';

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
    preferCanvas,
  }: {
    children: ReactNode;
    preferCanvas?: boolean;
  }) => (
    <div
      data-testid="panorama-leaflet-map"
      data-prefer-canvas={String(Boolean(preferCanvas))}
    >
      {children}
    </div>
  ),
  TileLayer: () => <div data-testid="leaflet-tile" />,
  CircleMarker: ({
    children,
    radius,
    pathOptions,
    eventHandlers,
  }: {
    children?: ReactNode;
    radius?: number;
    pathOptions?: { fillOpacity?: number; fillColor?: string };
    eventHandlers?: { click?: () => void };
  }) => (
    <div
      data-testid="panorama-marker"
      data-radius={radius}
      data-fill-opacity={pathOptions?.fillOpacity}
      data-fill-color={pathOptions?.fillColor}
      onClick={() => eventHandlers?.click?.()}
    >
      {children}
    </div>
  ),
  Popup: ({ children }: { children: ReactNode }) => (
    <div data-testid="panorama-popup">{children}</div>
  ),
  useMap: () => ({
    setView: vi.fn(),
    fitBounds: vi.fn(),
  }),
}));

vi.mock('recharts', async () => {
  const actual = await vi.importActual<typeof import('recharts')>('recharts');
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: ReactNode }) => (
      <div data-testid="recharts-container" style={{ width: 500, height: 320 }}>
        {children}
      </div>
    ),
    BarChart: ({
      data,
      children,
    }: {
      data?: Array<{ labelWithN: string; mediana_precio_m2_usd: number; isSmallSample: boolean }>;
      children: ReactNode;
    }) => (
      <div data-testid="ranking-barchart">
        {data?.map((item) => (
          <div
            key={item.labelWithN}
            data-testid="ranking-row"
            data-small-sample={String(item.isSmallSample)}
          >
            <span>{item.labelWithN}</span>
            <span>{item.mediana_precio_m2_usd}</span>
          </div>
        ))}
        {children}
      </div>
    ),
    Bar: ({
      dataKey,
      isAnimationActive,
    }: {
      dataKey?: string;
      isAnimationActive?: boolean;
    }) => (
      <div
        data-testid={`panorama-bar-${dataKey ?? 'unknown'}`}
        data-animation-active={String(isAnimationActive ?? true)}
      />
    ),
    XAxis: () => null,
    YAxis: () => null,
    CartesianGrid: () => null,
    Tooltip: () => null,
    Cell: () => null,
    LabelList: () => null,
  };
});

function makeLote(overrides: Partial<Lote> = {}): Lote {
  return {
    id_registro: 'LOT-1',
    fecha_extraccion: '2026-11-15',
    valle_corredor: 'Valle de Punilla',
    barrio_localidad: 'Villa Giardino',
    precio_usd: 15000,
    superficie_m2: 1000,
    banda_superficie: '<= 1.000 m2',
    banda_orden: 1,
    precio_m2_usd: 15,
    score_servicios: 3,
    tiene_agua: true,
    tiene_luz: true,
    tiene_escritura: true,
    tiene_arboleda: true,
    tiene_rio: false,
    tiene_servicios: true,
    pendiente_media_grados: 5,
    ndvi_sombra_verano: 0.6,
    distancia_rio_m: 350,
    riesgo_ambiental: 'BAJO',
    riesgo_orden: 1,
    campings_5km: 2,
    distancia_camping_min_km: 1.5,
    nps_proxy_zona: 55,
    precio_referencia_zona_m2: 25,
    descuento_vs_mediana_pct: 40,
    es_oportunidad_p1: true,
    segmento_n: 22,
    precio_referencia_segmento_m2: 25,
    descuento_vs_segmento_pct: 40,
    es_oportunidad_segmento: true,
    titulo_publicacion: 'Lote en Punilla',
    lat: -31.05,
    lon: -64.5,
    url_publicacion: 'https://articulo.mercadolibre.com.ar/LOT-1',
    url_google_maps: 'https://maps.google.com/?q=-31.05,-64.5',
    ...overrides,
  };
}

describe('PanoramaView', () => {
  it('computes the 6 mandatory KPIs using MEDIAN(precio_m2_usd) rather than average', () => {
    const lotes: Lote[] = [
      makeLote({
        id_registro: 'L1',
        precio_m2_usd: 10,
        superficie_m2: 500,
        es_oportunidad_segmento: true,
        tiene_escritura: true,
        riesgo_ambiental: 'BAJO',
        fecha_extraccion: '2026-11-10',
        barrio_localidad: 'Villa Giardino',
      }),
      makeLote({
        id_registro: 'L2',
        precio_m2_usd: 20,
        superficie_m2: 2000,
        es_oportunidad_segmento: false,
        tiene_escritura: true,
        riesgo_ambiental: 'MEDIO',
        fecha_extraccion: '2026-11-29',
        barrio_localidad: 'La Cumbre',
      }),
      makeLote({
        id_registro: 'L3',
        precio_m2_usd: 1000,
        superficie_m2: 15000,
        es_oportunidad_segmento: false,
        tiene_escritura: false,
        riesgo_ambiental: 'ALTO',
        fecha_extraccion: '2026-11-20',
        barrio_localidad: 'Capilla del Monte',
      }),
    ];

    const onOpenFicha = vi.fn();
    render(<PanoramaView lotes={lotes} totalLotes={894} onOpenFicha={onOpenFicha} />);

    // 1. Lotes Válidos Evaluados
    const evalCard = screen.getByRole('region', { name: 'Lotes Válidos Evaluados' });
    expect(within(evalCard).getByText('3')).toBeInTheDocument();

    // 2. Precio/m² Mediano (Median of [10, 20, 1000] = 20, NOT average 343.3)
    const medianCard = screen.getByRole('region', { name: 'Precio/m² Mediano' });
    expect(within(medianCard).getByText('US$ 20/m²')).toBeInTheDocument();
    expect(within(medianCard).getByText(/Mediana robusta/i)).toBeInTheDocument();

    // 3. % Oportunidades Reales (Segmento): 1/3 = 33,3%
    const opCard = screen.getByRole('region', { name: '% Oportunidades Reales (Segmento)' });
    expect(within(opCard).getByText('33,3%')).toBeInTheDocument();

    // 4. % Con Escritura Real: 2/3 = 66,7%
    const escCard = screen.getByRole('region', { name: '% Con Escritura Real' });
    expect(within(escCard).getByText('66,7%')).toBeInTheDocument();

    // 5. Lotes Excluidos por Riesgo ALTO: 1
    const riskCard = screen.getByRole('region', { name: 'Lotes Excluidos por Riesgo ALTO' });
    expect(within(riskCard).getByText('1')).toBeInTheDocument();

    // 6. Fecha de Corte: max 2026-11-29 + explicit disclaimer
    const dateCard = screen.getByRole('region', { name: 'Fecha de Corte' });
    expect(within(dateCard).getByText('2026-11-29')).toBeInTheDocument();
    expect(
      within(dateCard).getByText(/Corte transversal, no serie temporal/i)
    ).toBeInTheDocument();

    // Map uses Canvas renderer and mounts 0 popups initially (on-demand only)
    expect(screen.getByTestId('panorama-leaflet-map')).toHaveAttribute(
      'data-prefer-canvas',
      'true'
    );
    expect(screen.queryAllByTestId('panorama-popup')).toHaveLength(0);

    // Map markers: fillOpacity 0.65, traffic-light colors, proportional radii
    const markers = screen.getAllByTestId('panorama-marker');
    expect(markers).toHaveLength(3);
    for (const m of markers) {
      expect(m).toHaveAttribute('data-fill-opacity', '0.65');
    }
    expect(markers[0]).toHaveAttribute('data-fill-color', '#16a34a');
    expect(markers[1]).toHaveAttribute('data-fill-color', '#eab308');
    expect(markers[2]).toHaveAttribute('data-fill-color', '#dc2626');
    expect(Number(markers[2].getAttribute('data-radius'))).toBeGreaterThan(
      Number(markers[0].getAttribute('data-radius'))
    );

    // Clicking a marker mounts only 1 popup on demand; clicking "Ver ficha" calls onOpenFicha
    fireEvent.click(markers[0]);
    expect(screen.getAllByTestId('panorama-popup')).toHaveLength(1);
    expect(within(screen.getByTestId('panorama-popup')).getByText('L1')).toBeInTheDocument();
    const verFichaBtn = within(screen.getByTestId('panorama-popup')).getByRole('button', {
      name: /Ver ficha/i,
    });
    fireEvent.click(verFichaBtn);
    expect(onOpenFicha).toHaveBeenCalledWith('L1');

    // Clicking another marker replaces the single active popup
    fireEvent.click(markers[1]);
    expect(screen.getAllByTestId('panorama-popup')).toHaveLength(1);
    expect(within(screen.getByTestId('panorama-popup')).getByText('L2')).toBeInTheDocument();

    // Ranking Bar has animations disabled
    expect(screen.getByTestId('panorama-bar-mediana_precio_m2_usd')).toHaveAttribute(
      'data-animation-active',
      'false'
    );

    // Ranking shows explicit n and small-sample marker
    const rankingRows = screen.getAllByTestId('ranking-row');
    expect(rankingRows[0]).toHaveTextContent(/Capilla del Monte \(n=1\)/);
    expect(rankingRows[0]).toHaveAttribute('data-small-sample', 'true');

    // 5-stage ETL quality funnel
    const funnel = screen.getByRole('region', { name: 'Embudo de Calidad ETL' });
    expect(within(funnel).getByText(/1\. Crudo ML/)).toBeInTheDocument();
    expect(within(funnel).getByText('1.200')).toBeInTheDocument();
    expect(within(funnel).getByText('1.178')).toBeInTheDocument();
    expect(within(funnel).getByText('927')).toBeInTheDocument();
    expect(within(funnel).getByText('918')).toBeInTheDocument();
    expect(within(funnel).getByText('894')).toBeInTheDocument();
  });

  it('does not mount 894 simultaneous Popup subtrees when rendering 894 lots', () => {
    const lots894: Lote[] = Array.from({ length: 894 }, (_, idx) =>
      makeLote({
        id_registro: `LOT-${idx + 1}`,
        lat: -31.1 - idx * 0.0001,
        lon: -64.5 - idx * 0.0001,
      })
    );

    render(<PanoramaView lotes={lots894} totalLotes={894} onOpenFicha={vi.fn()} />);

    expect(screen.getAllByTestId('panorama-marker')).toHaveLength(894);
    expect(screen.queryAllByTestId('panorama-popup')).toHaveLength(0);
  });
});
