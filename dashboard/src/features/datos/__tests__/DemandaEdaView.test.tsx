import type { ReactNode } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import type { Lote, MetricaResumen } from '../../../types/campar';
import { DemandaEdaView } from '../DemandaEdaView';

vi.mock('recharts', async () => {
  const actual = await vi.importActual<typeof import('recharts')>('recharts');
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: ReactNode }) => (
      <div data-testid="recharts-container" style={{ width: 520, height: 320 }}>
        {children}
      </div>
    ),
    BarChart: ({
      children,
      data,
      layout,
    }: {
      children: ReactNode;
      data?: unknown[];
      layout?: string;
    }) => (
      <div
        data-testid="mock-barchart"
        data-count={data?.length ?? 0}
        data-layout={layout ?? 'horizontal'}
      >
        {children}
      </div>
    ),
    Bar: ({
      dataKey,
      name,
      isAnimationActive,
    }: {
      dataKey?: string;
      name?: string;
      isAnimationActive?: boolean;
    }) => (
      <div
        data-testid={`bar-${dataKey}`}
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
    ReferenceLine: ({
      x,
      y,
      label,
    }: {
      x?: number;
      y?: number;
      label?: unknown;
    }) => (
      <div
        data-testid="reference-line"
        data-x={x !== undefined ? String(x) : undefined}
        data-y={y !== undefined ? String(y) : undefined}
        data-label={typeof label === 'string' ? label : (label as { value?: string })?.value}
      />
    ),
    XAxis: ({ dataKey }: { dataKey?: string }) => (
      <div data-testid="xaxis" data-key={dataKey} />
    ),
    YAxis: ({ dataKey }: { dataKey?: string }) => (
      <div data-testid="yaxis" data-key={dataKey} />
    ),
    ZAxis: ({ dataKey }: { dataKey?: string }) => <div data-testid={`zaxis-${dataKey}`} />,
    CartesianGrid: () => null,
    Tooltip: () => null,
    Legend: () => null,
  };
});

function makeLote(overrides: Partial<Lote> = {}): Lote {
  return {
    id_registro: 'LOT-DM',
    fecha_extraccion: '2026-11-28',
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
    tiene_arboleda: true,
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
    precio_referencia_zona_m2: 24,
    descuento_vs_mediana_pct: 16,
    es_oportunidad_p1: false,
    segmento_n: 20,
    precio_referencia_segmento_m2: 24,
    descuento_vs_segmento_pct: 16,
    es_oportunidad_segmento: false,
    titulo_publicacion: 'Lote test',
    lat: -31.05,
    lon: -64.5,
    url_publicacion: 'https://articulo.mercadolibre.com.ar/LOT-DM',
    url_google_maps: 'https://maps.google.com/?q=-31.05,-64.5',
    ...overrides,
  };
}

describe('DemandaEdaView', () => {
  it('renders mandatory global scope banner, 4-quadrant bubble matrix with median reference lines, 3 global charts with sanitized topics, and live skewness + Spearman vs Pearson block', () => {
    const allLotes: Lote[] = [
      makeLote({
        id_registro: 'L1',
        barrio_localidad: 'Villa Giardino',
        precio_usd: 15000,
        superficie_m2: 1000,
        precio_m2_usd: 15,
        nps_proxy_zona: 60,
        ndvi_sombra_verano: 0.78,
        riesgo_ambiental: 'BAJO',
        pendiente_media_grados: 4,
        campings_5km: 5,
        distancia_rio_m: 120,
        score_servicios: 3,
        tiene_escritura: true,
      }),
      makeLote({
        id_registro: 'L2',
        barrio_localidad: 'Capilla del Monte',
        precio_usd: 22000,
        superficie_m2: 1100,
        precio_m2_usd: 20,
        nps_proxy_zona: 25,
        ndvi_sombra_verano: 0.72,
        riesgo_ambiental: 'MEDIO',
        pendiente_media_grados: 9,
        campings_5km: 2,
        distancia_rio_m: 400,
        score_servicios: 2,
        tiene_escritura: false,
      }),
      makeLote({
        id_registro: 'L3',
        barrio_localidad: 'Santa Rosa de Calamuchita',
        precio_usd: 50000,
        superficie_m2: 1250,
        precio_m2_usd: 40,
        nps_proxy_zona: 55,
        ndvi_sombra_verano: 0.45,
        riesgo_ambiental: 'BAJO',
        pendiente_media_grados: 7,
        campings_5km: 4,
        distancia_rio_m: 200,
        score_servicios: 3,
        tiene_escritura: true,
      }),
      makeLote({
        id_registro: 'L4',
        barrio_localidad: 'Cosquín',
        precio_usd: 180000,
        superficie_m2: 1500,
        precio_m2_usd: 120,
        nps_proxy_zona: 20,
        ndvi_sombra_verano: 0.4,
        riesgo_ambiental: 'ALTO',
        pendiente_media_grados: 16,
        campings_5km: 1,
        distancia_rio_m: 900,
        score_servicios: 1,
        tiene_escritura: false,
      }),
    ];

    const estrellas: MetricaResumen[] = [
      {
        id_registro: 'STAR-5',
        tipo_tabla: 'voz_turista_estrellas',
        titulo: '5 estrellas',
        metrica_nombre: '5_estrellas',
        metrica_cantidad: 1285,
        metrica_porcentaje: 73.3,
      },
      {
        id_registro: 'STAR-1',
        tipo_tabla: 'voz_turista_estrellas',
        titulo: '1 estrella',
        metrica_nombre: '1_estrella',
        metrica_cantidad: 120,
        metrica_porcentaje: 6.8,
      },
    ];

    const quejas: MetricaResumen[] = [
      {
        id_registro: 'Q-1',
        tipo_tabla: 'topico_queja_gmaps',
        titulo: 'br, atencion, dia, mala, rio',
        metrica_nombre: 'Cluster #1: br, atencion, dia, mala, rio<br/>',
        metrica_cantidad: 469,
        metrica_porcentaje: 75,
      },
    ];

    const infraestructura: MetricaResumen[] = [
      {
        id_registro: 'INFRA-1',
        tipo_tabla: 'infraestructura_lote',
        titulo: 'Agua corriente',
        metrica_nombre: 'Agua corriente',
        metrica_cantidad: 555,
        metrica_porcentaje: 62.1,
      },
    ];

    render(
      <DemandaEdaView
        lotesFiltrados={allLotes}
        allLotes={allLotes}
        estrellas={estrellas}
        quejas={quejas}
        infraestructura={infraestructura}
      />
    );

    // 1. Mandatory notice
    expect(
      screen.getByText(
        /Las estrellas, tópicos de queja y porcentajes globales aplican a nivel Sierras de Córdoba y no cambian con los filtros de localidad\./i
      )
    ).toBeInTheDocument();

    // 2. Quadrant matrix with median ReferenceLines (median NPS = 40, median NDVI = 0.585)
    const quadrantSection = screen.getByRole('region', {
      name: /Matriz de Cuadrantes de Oportunidad Turística/i,
    });
    const refLines = within(quadrantSection).getAllByTestId('reference-line');
    expect(refLines).toHaveLength(2);
    expect(refLines[0]).toHaveAttribute('data-x', '40');
    expect(refLines[1]).toHaveAttribute('data-y', '0.585');
    expect(within(quadrantSection).getByTestId('zaxis-n')).toBeInTheDocument();
    expect(within(quadrantSection).getByText(/Cuadrante I:/i)).toBeInTheDocument();
    expect(within(quadrantSection).getByText(/Cuadrante II:/i)).toBeInTheDocument();
    expect(within(quadrantSection).getByText(/Cuadrante III:/i)).toBeInTheDocument();
    expect(within(quadrantSection).getByText(/Cuadrante IV:/i)).toBeInTheDocument();
    expect(within(quadrantSection).getByTestId('bubble-series-Riesgo BAJO')).toHaveAttribute('data-animation-active', 'false');
    expect(within(quadrantSection).getByTestId('bubble-series-Riesgo MEDIO')).toHaveAttribute('data-animation-active', 'false');
    expect(within(quadrantSection).getByTestId('bubble-series-Riesgo ALTO')).toHaveAttribute('data-animation-active', 'false');

    // 3. Global charts (stars, sanitized complaints, infrastructure)
    const starsSection = screen.getByRole('region', {
      name: /Distribución de Estrellas Google Maps/i,
    });
    expect(within(starsSection).getByText(/5 ★/)).toBeInTheDocument();
    expect(within(starsSection).getByText(/73,3%/)).toBeInTheDocument();
    expect(within(starsSection).getByTestId('bar-porcentaje')).toHaveAttribute('data-animation-active', 'false');

    const quejasSection = screen.getByRole('region', {
      name: /Top Quejas de Turistas/i,
    });
    expect(within(quejasSection).getByText('Cluster #1: atencion, dia, mala, rio')).toBeInTheDocument();
    expect(within(quejasSection).queryByText(/\bbr\b/i)).not.toBeInTheDocument();
    expect(within(quejasSection).getByTestId('bar-porcentaje')).toHaveAttribute('data-animation-active', 'false');

    const infraSection = screen.getByRole('region', {
      name: /Infraestructura Real Declarada/i,
    });
    expect(within(infraSection).getByText('Agua corriente')).toBeInTheDocument();
    expect(within(infraSection).getByText(/62,1%/)).toBeInTheDocument();
    expect(within(infraSection).getByTestId('bar-porcentaje')).toHaveAttribute('data-animation-active', 'false');

    // 4. Methodological block: live skewness + live Spearman vs Pearson for all 8 variables
    const skewSection = screen.getByLabelText(/Asimetría de precios y transformación logarítmica/i);
    expect(within(skewSection).getAllByText('precio_usd').length).toBeGreaterThanOrEqual(1);
    expect(within(skewSection).getAllByText('precio_m2_usd').length).toBeGreaterThanOrEqual(1);
    expect(within(skewSection).getAllByText('log(precio_m2_usd)').length).toBeGreaterThanOrEqual(1);
    expect(within(skewSection).getByText('1,78')).toBeInTheDocument();
    expect(within(skewSection).getByText('1,72')).toBeInTheDocument();
    expect(within(skewSection).getByText('0,98')).toBeInTheDocument();

    const corrSection = screen.getByLabelText(/Correlaciones en vivo Spearman vs Pearson/i);
    for (const varName of [
      'superficie_m2',
      'pendiente_media_grados',
      'campings_5km',
      'distancia_rio_m',
      'ndvi_sombra_verano',
      'nps_proxy_zona',
      'score_servicios',
      'tiene_escritura',
    ]) {
      expect(within(corrSection).getAllByText(varName).length).toBeGreaterThanOrEqual(1);
    }
    expect(within(corrSection).getByText(/Producto 2/i)).toBeInTheDocument();
    expect(within(corrSection).getByTestId('bar-spearman')).toHaveAttribute('data-animation-active', 'false');
    expect(within(corrSection).getByTestId('bar-pearson')).toHaveAttribute('data-animation-active', 'false');
  });
});
