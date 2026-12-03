import type { ReactNode } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import type { Lote } from '../../../types/campar';
import { PrecioOportunidadView } from '../PrecioOportunidadView';

vi.mock('recharts', async () => {
  const actual = await vi.importActual<typeof import('recharts')>('recharts');
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: ReactNode }) => (
      <div data-testid="recharts-container" style={{ width: 520, height: 320 }}>
        {children}
      </div>
    ),
    ScatterChart: ({ children }: { children: ReactNode }) => (
      <div data-testid="loglog-scatter-chart">{children}</div>
    ),
    Scatter: ({
      name,
      data,
      isAnimationActive,
    }: {
      name?: string;
      data?: Array<{ id_registro: string; superficie_m2: number; precio_m2_usd: number }>;
      isAnimationActive?: boolean;
    }) => (
      <div
        data-testid={`scatter-series-${name ?? 'unknown'}`}
        data-count={data?.length ?? 0}
        data-animation-active={String(isAnimationActive ?? true)}
      />
    ),
    XAxis: ({ scale, dataKey }: { scale?: string; dataKey?: string }) => (
      <div data-testid={`xaxis-${dataKey}`} data-scale={scale} />
    ),
    YAxis: ({ scale, dataKey }: { scale?: string; dataKey?: string }) => (
      <div data-testid={`yaxis-${dataKey}`} data-scale={scale} />
    ),
    ZAxis: () => null,
    CartesianGrid: () => null,
    Tooltip: () => null,
    Legend: () => null,
  };
});

function makeLote(overrides: Partial<Lote> = {}): Lote {
  return {
    id_registro: 'LOT-BASE',
    fecha_extraccion: '2026-11-20',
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
    pendiente_media_grados: 8,
    ndvi_sombra_verano: 0.55,
    distancia_rio_m: 400,
    riesgo_ambiental: 'BAJO',
    riesgo_orden: 1,
    campings_5km: 2,
    distancia_camping_min_km: 1.5,
    nps_proxy_zona: 52,
    precio_referencia_zona_m2: 30,
    descuento_vs_mediana_pct: 33,
    es_oportunidad_p1: true,
    segmento_n: 25,
    precio_referencia_segmento_m2: 30,
    descuento_vs_segmento_pct: 33,
    es_oportunidad_segmento: true,
    titulo_publicacion: 'Lote base en Giardino',
    lat: -31.05,
    lon: -64.5,
    url_publicacion: 'https://articulo.mercadolibre.com.ar/LOT-BASE',
    url_google_maps: 'https://maps.google.com/?q=-31.05,-64.5',
    ...overrides,
  };
}

describe('PrecioOportunidadView', () => {
  it('renders log-log scatter with live Spearman and Pearson coefficients by risk level', () => {
    const lotes: Lote[] = [
      makeLote({
        id_registro: 'L-SMALL',
        superficie_m2: 500,
        precio_m2_usd: 40,
        precio_usd: 20000,
        riesgo_ambiental: 'BAJO',
      }),
      makeLote({
        id_registro: 'L-MID',
        superficie_m2: 2000,
        precio_m2_usd: 20,
        precio_usd: 40000,
        riesgo_ambiental: 'MEDIO',
        banda_superficie: '1.001 - 3.000 m2',
        banda_orden: 2,
      }),
      makeLote({
        id_registro: 'L-LARGE',
        superficie_m2: 10000,
        precio_m2_usd: 10,
        precio_usd: 100000,
        riesgo_ambiental: 'ALTO',
        banda_superficie: '3.001 - 10.000 m2',
        banda_orden: 3,
      }),
    ];

    render(<PrecioOportunidadView lotes={lotes} onOpenFicha={vi.fn()} />);

    expect(screen.getByTestId('loglog-scatter-chart')).toBeInTheDocument();
    expect(screen.getByTestId('xaxis-superficie_m2')).toHaveAttribute('data-scale', 'log');
    expect(screen.getByTestId('yaxis-precio_m2_usd')).toHaveAttribute('data-scale', 'log');

    expect(screen.getByTestId('scatter-series-Riesgo BAJO')).toHaveAttribute('data-count', '1');
    expect(screen.getByTestId('scatter-series-Riesgo MEDIO')).toHaveAttribute('data-count', '1');
    expect(screen.getByTestId('scatter-series-Riesgo ALTO')).toHaveAttribute('data-count', '1');
    expect(screen.getByTestId('scatter-series-Riesgo BAJO')).toHaveAttribute(
      'data-animation-active',
      'false'
    );
    expect(screen.getByTestId('scatter-series-Riesgo MEDIO')).toHaveAttribute(
      'data-animation-active',
      'false'
    );
    expect(screen.getByTestId('scatter-series-Riesgo ALTO')).toHaveAttribute(
      'data-animation-active',
      'false'
    );

    // Monotonic decreasing relationship -> Spearman = -1,00
    const corrSection = screen.getByRole('region', { name: /Efecto Tamaño/i });
    expect(within(corrSection).getByText(/Spearman/i)).toBeInTheDocument();
    expect(within(corrSection).getByText(/-1,00/)).toBeInTheDocument();
    expect(within(corrSection).getByText(/Pearson/i)).toBeInTheDocument();
  });

  it('orders the heat matrix columns strictly by banda_orden and displays % and (n=...)', () => {
    const lotes: Lote[] = [
      makeLote({
        id_registro: 'B3',
        barrio_localidad: 'La Cumbre',
        banda_superficie: '3.001 - 10.000 m2',
        banda_orden: 3,
        es_oportunidad_segmento: true,
      }),
      makeLote({
        id_registro: 'B1',
        barrio_localidad: 'La Cumbre',
        banda_superficie: '<= 1.000 m2',
        banda_orden: 1,
        es_oportunidad_segmento: false,
      }),
      makeLote({
        id_registro: 'B4',
        barrio_localidad: 'Villa Giardino',
        banda_superficie: '> 10.000 m2',
        banda_orden: 4,
        es_oportunidad_segmento: true,
      }),
      makeLote({
        id_registro: 'B2',
        barrio_localidad: 'Villa Giardino',
        banda_superficie: '1.001 - 3.000 m2',
        banda_orden: 2,
        es_oportunidad_segmento: false,
      }),
    ];

    render(<PrecioOportunidadView lotes={lotes} onOpenFicha={vi.fn()} />);

    const matrixSection = screen.getByRole('region', { name: /Matriz de Calor/i });
    const table = within(matrixSection).getByRole('table');
    const headers = within(table).getAllByRole('columnheader').map((h) => h.textContent?.trim());

    expect(headers).toEqual([
      'Localidad',
      '<= 1.000 m2',
      '1.001 - 3.000 m2',
      '3.001 - 10.000 m2',
      '> 10.000 m2',
    ]);

    expect(within(table).getAllByText('(n=1)')).toHaveLength(4);
    expect(within(table).getAllByText('100%')).toHaveLength(2);
    expect(within(table).getAllByText('0%')).toHaveLength(2);
  });

  it('enforces Top Oportunidades mandatory rule (riesgo != ALTO, pendiente <= 12, descuento >= 20), sorts descending, and updates dynamically with investor simulator', () => {
    const onOpenFicha = vi.fn();
    const lotes: Lote[] = [
      makeLote({
        id_registro: 'TOP-HIGH',
        titulo_publicacion: 'Oportunidad Top 45%',
        barrio_localidad: 'Villa Giardino',
        precio_usd: 18000,
        riesgo_ambiental: 'BAJO',
        pendiente_media_grados: 6,
        descuento_vs_segmento_pct: 45,
        tiene_escritura: true,
        tiene_agua: true,
        tiene_luz: true,
      }),
      makeLote({
        id_registro: 'TOP-MID',
        titulo_publicacion: 'Oportunidad Media 25%',
        barrio_localidad: 'La Cumbre',
        precio_usd: 32000,
        riesgo_ambiental: 'MEDIO',
        pendiente_media_grados: 12,
        descuento_vs_segmento_pct: 25,
        tiene_escritura: false,
        tiene_agua: true,
        tiene_luz: false,
      }),
      makeLote({
        id_registro: 'FAIL-ALTO',
        titulo_publicacion: 'Excluido Riesgo Alto',
        riesgo_ambiental: 'ALTO',
        pendiente_media_grados: 4,
        descuento_vs_segmento_pct: 50,
      }),
      makeLote({
        id_registro: 'FAIL-SLOPE',
        titulo_publicacion: 'Excluido Pendiente 13',
        riesgo_ambiental: 'BAJO',
        pendiente_media_grados: 13,
        descuento_vs_segmento_pct: 40,
      }),
      makeLote({
        id_registro: 'FAIL-DISC',
        titulo_publicacion: 'Excluido Descuento 19',
        riesgo_ambiental: 'BAJO',
        pendiente_media_grados: 5,
        descuento_vs_segmento_pct: 19,
      }),
      makeLote({
        id_registro: 'FAIL-NULL-SLOPE',
        titulo_publicacion: 'Excluido Pendiente Nula',
        riesgo_ambiental: 'BAJO',
        pendiente_media_grados: null,
        descuento_vs_segmento_pct: 35,
      }),
    ];

    render(<PrecioOportunidadView lotes={lotes} onOpenFicha={onOpenFicha} />);

    const topSection = screen.getByRole('region', { name: /Top Oportunidades para Visitar Primero/i });

    // Initial KPI: 2 qualifying lots across 2 localities
    expect(
      within(topSection).getByText(/Con tus filtros quedan\s*2\s*lotes aptos en\s*2\s*localidades/i)
    ).toBeInTheDocument();

    // Excluded lots must NOT appear
    expect(within(topSection).queryByText('Excluido Riesgo Alto')).not.toBeInTheDocument();
    expect(within(topSection).queryByText('Excluido Pendiente 13')).not.toBeInTheDocument();
    expect(within(topSection).queryByText('Excluido Descuento 19')).not.toBeInTheDocument();
    expect(within(topSection).queryByText('Excluido Pendiente Nula')).not.toBeInTheDocument();

    // Verify descending order in desktop table
    const table = within(topSection).getByRole('table');
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('TOP-HIGH');
    expect(rows[1]).toHaveTextContent('TOP-MID');

    // Action buttons: Ver aviso, Maps, Ficha
    const fichaButtons = within(rows[0]).getAllByRole('button', { name: /Ficha/i });
    fireEvent.click(fichaButtons[0]);
    expect(onOpenFicha).toHaveBeenCalledWith('TOP-HIGH');
    expect(within(rows[0]).getByRole('link', { name: /Ver aviso/i })).toHaveAttribute(
      'href',
      'https://articulo.mercadolibre.com.ar/LOT-BASE'
    );
    expect(within(rows[0]).getByRole('link', { name: /Maps/i })).toHaveAttribute(
      'href',
      'https://maps.google.com/?q=-31.05,-64.5'
    );

    // Investor Simulator: toggle Con Escritura -> only TOP-HIGH remains (1 lot in 1 locality)
    const escrituraCheckbox = within(topSection).getByLabelText(/Con Escritura/i);
    fireEvent.click(escrituraCheckbox);

    expect(
      within(topSection).getByText(/Con tus filtros quedan\s*1\s*lote apto en\s*1\s*localidad/i)
    ).toBeInTheDocument();
    expect(within(table).getAllByRole('row').slice(1)).toHaveLength(1);
    expect(within(table).queryByText('TOP-MID')).not.toBeInTheDocument();

    // Uncheck Con Escritura and filter by max budget slider -> 25000 excludes TOP-MID (32000)
    fireEvent.click(escrituraCheckbox);
    const budgetInput = within(topSection).getByLabelText(/Presupuesto máximo \(USD\)/i);
    fireEvent.change(budgetInput, { target: { value: '25000' } });

    expect(
      within(topSection).getByText(/Con tus filtros quedan\s*1\s*lote apto en\s*1\s*localidad/i)
    ).toBeInTheDocument();
    expect(within(table).queryByText('TOP-MID')).not.toBeInTheDocument();
  });

  it('paginates Top Oportunidades table initially to 30 rows with a Mostrar más button', () => {
    const manyLotes: Lote[] = Array.from({ length: 65 }, (_, idx) =>
      makeLote({
        id_registro: `TOP-${idx + 1}`,
        titulo_publicacion: `Lote oportunidad #${idx + 1}`,
        riesgo_ambiental: 'BAJO',
        pendiente_media_grados: 5,
        descuento_vs_segmento_pct: 50 - idx * 0.2,
      })
    );

    render(<PrecioOportunidadView lotes={manyLotes} onOpenFicha={vi.fn()} />);

    const topSection = screen.getByRole('region', { name: /Top Oportunidades para Visitar Primero/i });
    const table = within(topSection).getByRole('table');

    // Initial render limits to 30 rows
    expect(within(table).getAllByRole('row').slice(1)).toHaveLength(30);
    expect(within(topSection).getByText(/Mostrando 30 de 65/i)).toBeInTheDocument();

    // Load next batch (+30 -> 60)
    const showMoreBtn = within(topSection).getByRole('button', { name: /Mostrar más/i });
    fireEvent.click(showMoreBtn);
    expect(within(table).getAllByRole('row').slice(1)).toHaveLength(60);
    expect(within(topSection).getByText(/Mostrando 60 de 65/i)).toBeInTheDocument();

    // Load remaining (+5 -> 65) and button disappears
    fireEvent.click(within(topSection).getByRole('button', { name: /Mostrar más/i }));
    expect(within(table).getAllByRole('row').slice(1)).toHaveLength(65);
    expect(within(topSection).getByText(/Mostrando 65 de 65/i)).toBeInTheDocument();
    expect(within(topSection).queryByRole('button', { name: /Mostrar más/i })).not.toBeInTheDocument();
  });
});
