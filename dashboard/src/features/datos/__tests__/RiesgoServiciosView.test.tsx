import type { ReactNode } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import type { Lote } from '../../../types/campar';
import { RiesgoServiciosView } from '../RiesgoServiciosView';

vi.mock('recharts', async () => {
  const actual = await vi.importActual<typeof import('recharts')>('recharts');
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: ReactNode }) => (
      <div data-testid="recharts-container" style={{ width: 520, height: 320 }}>
        {children}
      </div>
    ),
    BarChart: ({ children, data }: { children: ReactNode; data?: unknown[] }) => (
      <div data-testid="mock-barchart" data-count={data?.length ?? 0}>
        {children}
      </div>
    ),
    Bar: ({
      dataKey,
      stackId,
      name,
      isAnimationActive,
    }: {
      dataKey?: string;
      stackId?: string;
      name?: string;
      isAnimationActive?: boolean;
    }) => (
      <div
        data-testid={`bar-${dataKey}`}
        data-stack-id={stackId ?? 'none'}
        data-name={name}
        data-animation-active={String(isAnimationActive ?? true)}
      />
    ),
    ScatterChart: ({ children }: { children: ReactNode }) => (
      <div data-testid="mock-scatterchart">{children}</div>
    ),
    Scatter: ({
      name,
      data,
      isAnimationActive,
    }: {
      name?: string;
      data?: unknown[];
      isAnimationActive?: boolean;
    }) => (
      <div
        data-testid={`bubble-series-${name ?? 'unknown'}`}
        data-count={data?.length ?? 0}
        data-animation-active={String(isAnimationActive ?? true)}
      />
    ),
    ReferenceLine: ({ x, label }: { x?: number; label?: unknown }) => (
      <div
        data-testid="reference-line"
        data-x={x}
        data-label={typeof label === 'string' ? label : (label as { value?: string })?.value}
      />
    ),
    XAxis: () => null,
    YAxis: ({ domain }: { domain?: [number, number] }) => (
      <div data-testid="yaxis" data-domain={domain ? JSON.stringify(domain) : undefined} />
    ),
    ZAxis: ({ dataKey }: { dataKey?: string }) => <div data-testid={`zaxis-${dataKey}`} />,
    CartesianGrid: () => null,
    Tooltip: () => null,
    Legend: () => null,
  };
});

function makeLote(overrides: Partial<Lote> = {}): Lote {
  return {
    id_registro: 'LOT-RS',
    fecha_extraccion: '2026-11-22',
    valle_corredor: 'Valle de Punilla',
    barrio_localidad: 'Villa Giardino',
    precio_usd: 22000,
    superficie_m2: 1100,
    banda_superficie: '1.001 - 3.000 m2',
    banda_orden: 2,
    precio_m2_usd: 20,
    score_servicios: 2,
    tiene_agua: true,
    tiene_luz: true,
    tiene_escritura: false,
    tiene_arboleda: true,
    tiene_rio: false,
    tiene_servicios: true,
    pendiente_media_grados: 8,
    ndvi_sombra_verano: 0.6,
    distancia_rio_m: 350,
    riesgo_ambiental: 'BAJO',
    riesgo_orden: 1,
    campings_5km: 2,
    distancia_camping_min_km: 1.8,
    nps_proxy_zona: 50,
    precio_referencia_zona_m2: 24,
    descuento_vs_mediana_pct: 16.6,
    es_oportunidad_p1: false,
    segmento_n: 20,
    precio_referencia_segmento_m2: 24,
    descuento_vs_segmento_pct: 16.6,
    es_oportunidad_segmento: false,
    titulo_publicacion: 'Lote test',
    lat: -31.05,
    lon: -64.5,
    url_publicacion: 'https://articulo.mercadolibre.com.ar/LOT-RS',
    url_google_maps: 'https://maps.google.com/?q=-31.05,-64.5',
    ...overrides,
  };
}

describe('RiesgoServiciosView', () => {
  it('renders stacked risk bars with ALTO callout, slope vs price bubbles with 12° reference line, unstacked 0-100 grouped service bars, and Valle x Riesgo matrix', () => {
    const lotes: Lote[] = [
      makeLote({
        id_registro: 'P-1',
        valle_corredor: 'Valle de Punilla',
        barrio_localidad: 'Villa Giardino',
        riesgo_ambiental: 'BAJO',
        riesgo_orden: 1,
        pendiente_media_grados: 6,
        precio_m2_usd: 25,
        tiene_agua: true,
        tiene_luz: true,
        tiene_escritura: true,
      }),
      makeLote({
        id_registro: 'P-2',
        valle_corredor: 'Valle de Punilla',
        barrio_localidad: 'Capilla del Monte',
        riesgo_ambiental: 'ALTO',
        riesgo_orden: 3,
        pendiente_media_grados: 16,
        precio_m2_usd: 12,
        tiene_agua: false,
        tiene_luz: true,
        tiene_escritura: false,
      }),
      makeLote({
        id_registro: 'C-1',
        valle_corredor: 'Valle de Calamuchita',
        barrio_localidad: 'Santa Rosa de Calamuchita',
        riesgo_ambiental: 'MEDIO',
        riesgo_orden: 2,
        pendiente_media_grados: 10,
        precio_m2_usd: 30,
        tiene_agua: true,
        tiene_luz: false,
        tiene_escritura: true,
      }),
      makeLote({
        id_registro: 'C-2',
        valle_corredor: 'Valle de Calamuchita',
        barrio_localidad: 'Santa Rosa de Calamuchita',
        riesgo_ambiental: 'MEDIO',
        riesgo_orden: 2,
        pendiente_media_grados: 12,
        precio_m2_usd: 40,
        tiene_agua: true,
        tiene_luz: true,
        tiene_escritura: true,
      }),
    ];

    render(<RiesgoServiciosView lotes={lotes} />);

    // 1. Stacked risk bars + ALTO callout
    const riskSection = screen.getByRole('region', { name: /Riesgo Ambiental por Localidad/i });
    expect(within(riskSection).getByTestId('bar-riesgo_bajo')).toHaveAttribute('data-stack-id', 'riesgo');
    expect(within(riskSection).getByTestId('bar-riesgo_medio')).toHaveAttribute('data-stack-id', 'riesgo');
    expect(within(riskSection).getByTestId('bar-riesgo_alto')).toHaveAttribute('data-stack-id', 'riesgo');
    expect(within(riskSection).getByTestId('bar-riesgo_bajo')).toHaveAttribute('data-animation-active', 'false');
    expect(within(riskSection).getByTestId('bar-riesgo_medio')).toHaveAttribute('data-animation-active', 'false');
    expect(within(riskSection).getByTestId('bar-riesgo_alto')).toHaveAttribute('data-animation-active', 'false');
    expect(within(riskSection).getByText(/1 lote en riesgo ALTO/i)).toBeInTheDocument();

    // 2. Bubbles Pendiente vs Precio with ReferenceLine at x=12
    const bubbleSection = screen.getByRole('region', { name: /Pendiente vs\. Precio/i });
    const refLine = within(bubbleSection).getByTestId('reference-line');
    expect(refLine).toHaveAttribute('data-x', '12');
    expect(refLine).toHaveAttribute('data-label', 'Límite apto 12°');
    expect(within(bubbleSection).getByTestId('zaxis-n')).toBeInTheDocument();
    expect(within(bubbleSection).getByTestId('bubble-series-Riesgo BAJO')).toHaveAttribute('data-animation-active', 'false');
    expect(within(bubbleSection).getByTestId('bubble-series-Riesgo MEDIO')).toHaveAttribute('data-animation-active', 'false');
    expect(within(bubbleSection).getByTestId('bubble-series-Riesgo ALTO')).toHaveAttribute('data-animation-active', 'false');

    // 3. Grouped (NON-stacked) service bars on 0-100 scale
    const servicesSection = screen.getByRole('region', { name: /Servicios Reales por Localidad/i });
    expect(within(servicesSection).getByTestId('bar-pct_agua')).toHaveAttribute('data-stack-id', 'none');
    expect(within(servicesSection).getByTestId('bar-pct_luz')).toHaveAttribute('data-stack-id', 'none');
    expect(within(servicesSection).getByTestId('bar-pct_escritura')).toHaveAttribute(
      'data-stack-id',
      'none'
    );
    expect(within(servicesSection).getByTestId('bar-pct_agua')).toHaveAttribute('data-animation-active', 'false');
    expect(within(servicesSection).getByTestId('bar-pct_luz')).toHaveAttribute('data-animation-active', 'false');
    expect(within(servicesSection).getByTestId('bar-pct_escritura')).toHaveAttribute('data-animation-active', 'false');
    expect(within(servicesSection).getByTestId('yaxis')).toHaveAttribute('data-domain', '[0,100]');

    // 4. Cruce Valle × Riesgo Ambiental (renders in both responsive mobile cards and desktop table)
    const crossSection = screen.getByRole('region', { name: /Cruce Valle × Riesgo Ambiental/i });
    expect(within(crossSection).getAllByText('Valle de Calamuchita').length).toBeGreaterThanOrEqual(1);
    expect(within(crossSection).getAllByText('Valle de Punilla').length).toBeGreaterThanOrEqual(1);
    // Calamuchita MEDIO has 2 lots, median(30, 40) = US$ 35/m²
    const crossTable = within(crossSection).getByRole('table');
    expect(within(crossTable).getByText(/US\$ 35\/m²/)).toBeInTheDocument();
  });
});
