import { useDeferredValue, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { FileText, Filter, RotateCcw, SlidersHorizontal, TrendingDown } from 'lucide-react';
import { RiesgoBadge, ServicePill } from '../../components/Badges';
import { SafeLink } from '../../components/SafeLink';
import type { Lote, RiesgoAmbiental } from '../../types/campar';
import { formatCurrencyUSD, formatNumber, formatPercent } from '../../utils/parse';
import { buildHeatMatrix, pearson, spearman } from '../../utils/stats';

export interface PrecioOportunidadViewProps {
  lotes: Lote[];
  onOpenFicha: (id: string) => void;
}

const TOP_OPORTUNIDADES_PAGE_SIZE = 30;

const RIESGO_SERIES: Array<{ key: RiesgoAmbiental; label: string; color: string }> = [
  { key: 'BAJO', label: 'Riesgo BAJO', color: '#16a34a' },
  { key: 'MEDIO', label: 'Riesgo MEDIO', color: '#eab308' },
  { key: 'ALTO', label: 'Riesgo ALTO', color: '#dc2626' },
];

function formatCorrelation(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function getHeatCellStyle(pct: number): { backgroundColor: string; color: string } {
  if (pct >= 50) {
    return { backgroundColor: '#1b4332', color: '#ffffff' };
  }
  if (pct >= 30) {
    return { backgroundColor: '#2d6a4f', color: '#ffffff' };
  }
  if (pct >= 15) {
    return { backgroundColor: '#74c69d', color: '#14211b' };
  }
  if (pct > 0) {
    return { backgroundColor: '#d8f3dc', color: '#14211b' };
  }
  return { backgroundColor: 'var(--color-surface-muted)', color: 'var(--color-ink-muted)' };
}

/**
 * Mandatory safety/value filter for "Top Oportunidades para Visitar Primero":
 * excludes ALTO environmental risk, requires slope <= 12° and segment discount >= 20%.
 */
function qualifiesTopOportunidad(lote: Lote): boolean {
  return (
    lote.riesgo_ambiental !== 'ALTO' &&
    lote.pendiente_media_grados !== null &&
    Number.isFinite(lote.pendiente_media_grados) &&
    lote.pendiente_media_grados <= 12 &&
    lote.descuento_vs_segmento_pct !== null &&
    Number.isFinite(lote.descuento_vs_segmento_pct) &&
    lote.descuento_vs_segmento_pct >= 20
  );
}

interface ScatterTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: Lote }>;
}

function LogLogScatterTooltip({ active, payload }: ScatterTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const lote = payload[0].payload;

  return (
    <div
      className="max-w-xs rounded-lg border px-3 py-2 text-xs shadow-md"
      style={{
        backgroundColor: 'var(--color-surface-card)',
        borderColor: 'var(--color-border)',
        color: 'var(--color-ink)',
      }}
    >
      <p className="font-bold">{lote.titulo_publicacion || lote.id_registro}</p>
      <p style={{ color: 'var(--color-ink-muted)' }}>
        {lote.barrio_localidad} · {lote.id_registro}
      </p>
      <div className="mt-1.5 space-y-0.5">
        <p>
          Superficie: <strong>{formatNumber(lote.superficie_m2)} m²</strong>
        </p>
        <p>
          Precio/m²: <strong>{formatCurrencyUSD(lote.precio_m2_usd, 1)}/m²</strong>
        </p>
        <p>
          Precio total: <strong>{formatCurrencyUSD(lote.precio_usd)}</strong>
        </p>
        <p>
          Riesgo ambiental: <strong>{lote.riesgo_ambiental}</strong>
        </p>
      </div>
    </div>
  );
}

/**
 * Vista 2 de Datos EDA: Precio, Tamaño y Oportunidad.
 * Incluye dispersión Log-Log ("Efecto Tamaño"), matriz de calor localidad × banda,
 * simulador rápido de inversor y tabla accionable "Top Oportunidades para Visitar Primero".
 */
export function PrecioOportunidadView({ lotes, onOpenFicha }: PrecioOportunidadViewProps) {
  const [presupuestoMax, setPresupuestoMax] = useState<number | null>(null);
  const deferredPresupuestoMax = useDeferredValue(presupuestoMax);
  const [soloConEscritura, setSoloConEscritura] = useState(false);
  const [soloConAgua, setSoloConAgua] = useState(false);
  const [visibleCount, setVisibleCount] = useState(TOP_OPORTUNIDADES_PAGE_SIZE);
  const [prevLotes, setPrevLotes] = useState(lotes);

  if (prevLotes !== lotes) {
    setPrevLotes(lotes);
    setVisibleCount(TOP_OPORTUNIDADES_PAGE_SIZE);
  }

  // 1. Dispersión Log-Log + correlaciones Spearman y Pearson en vivo
  const scatterAnalysis = useMemo(() => {
    const valid = lotes.filter(
      (l) =>
        Number.isFinite(l.superficie_m2) &&
        l.superficie_m2 > 0 &&
        Number.isFinite(l.precio_m2_usd) &&
        l.precio_m2_usd > 0
    );

    const xs = valid.map((l) => l.superficie_m2);
    const ys = valid.map((l) => l.precio_m2_usd);

    const byRisk: Record<RiesgoAmbiental, Lote[]> = {
      BAJO: [],
      MEDIO: [],
      ALTO: [],
    };
    for (const l of valid) {
      byRisk[l.riesgo_ambiental].push(l);
    }

    return {
      count: valid.length,
      spearmanCoef: spearman(xs, ys),
      pearsonCoef: pearson(xs, ys),
      byRisk,
    };
  }, [lotes]);

  // 2. Matriz de Calor (barrio_localidad × banda_superficie ordenada por banda_orden)
  const heatMatrix = useMemo(() => buildHeatMatrix(lotes), [lotes]);

  // 3. Base Top Oportunidades (regla fija obligatoria)
  const baseTopLotes = useMemo(() => lotes.filter(qualifiesTopOportunidad), [lotes]);

  const sliderMaxBudget = useMemo(() => {
    let maxPrice = 0;
    for (const l of lotes) {
      if (Number.isFinite(l.precio_usd) && l.precio_usd > maxPrice) {
        maxPrice = l.precio_usd;
      }
    }
    const rounded = Math.ceil(maxPrice / 5000) * 5000;
    return Math.max(100000, rounded);
  }, [lotes]);

  // 4. Simulador de Inversor + ordenamiento descendente por descuento_vs_segmento_pct
  const topOportunidades = useMemo(() => {
    return baseTopLotes
      .filter((lote) => {
        if (deferredPresupuestoMax !== null && lote.precio_usd > deferredPresupuestoMax) {
          return false;
        }
        if (soloConEscritura && !lote.tiene_escritura) return false;
        if (soloConAgua && !lote.tiene_agua) return false;
        return true;
      })
      .sort(
        (a, b) =>
          (b.descuento_vs_segmento_pct ?? 0) - (a.descuento_vs_segmento_pct ?? 0) ||
          a.precio_usd - b.precio_usd
      );
  }, [baseTopLotes, deferredPresupuestoMax, soloConEscritura, soloConAgua]);

  const visibleTopOportunidades = useMemo(
    () => topOportunidades.slice(0, visibleCount),
    [topOportunidades, visibleCount]
  );

  const localidadesCount = useMemo(() => {
    const locs = new Set<string>();
    for (const lote of topOportunidades) {
      if (lote.barrio_localidad) locs.add(lote.barrio_localidad);
    }
    return locs.size;
  }, [topOportunidades]);

  const effectiveSliderValue =
    presupuestoMax !== null ? Math.min(presupuestoMax, sliderMaxBudget) : sliderMaxBudget;

  const hasSimulatorFilters =
    presupuestoMax !== null || soloConEscritura || soloConAgua;

  function resetSimulator() {
    setPresupuestoMax(null);
    setSoloConEscritura(false);
    setSoloConAgua(false);
    setVisibleCount(TOP_OPORTUNIDADES_PAGE_SIZE);
  }

  return (
    <div className="space-y-6">
      {/* 1. Dispersión Log-Log ("Efecto Tamaño") */}
      <section
        aria-label="Efecto Tamaño: Dispersión Log-Log Superficie vs Precio/m²"
        className="rounded-xl border p-4 sm:p-5"
        style={{
          backgroundColor: 'var(--color-surface-card)',
          borderColor: 'var(--color-border)',
        }}
      >
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold" style={{ color: 'var(--color-ink)' }}>
              Efecto Tamaño: Superficie vs. Precio/m² (Escala Log-Log)
            </h2>
            <p className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>
              Relación no lineal entre superficie del lote (m²) y valor unitario (US$/m²),
              segmentada por riesgo ambiental ({formatNumber(scatterAnalysis.count)} lotes).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--color-surface-muted)',
                borderColor: 'var(--color-border)',
                color: 'var(--color-ink)',
              }}
            >
              <span>Spearman ρ:</span>
              <strong className="font-mono">{formatCorrelation(scatterAnalysis.spearmanCoef)}</strong>
            </span>
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--color-surface-muted)',
                borderColor: 'var(--color-border)',
                color: 'var(--color-ink)',
              }}
            >
              <span>Pearson r:</span>
              <strong className="font-mono">{formatCorrelation(scatterAnalysis.pearsonCoef)}</strong>
            </span>
          </div>
        </div>

        {scatterAnalysis.count === 0 ? (
          <div className="py-12 text-center text-sm" style={{ color: 'var(--color-ink-muted)' }}>
            No hay lotes con superficie y precio positivos para graficar en escala logarítmica.
          </div>
        ) : (
          <div className="h-[320px] w-full sm:h-[360px]">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 12, right: 16, bottom: 20, left: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#dce3da" />
                <XAxis
                  type="number"
                  dataKey="superficie_m2"
                  name="Superficie (m²)"
                  scale="log"
                  domain={['auto', 'auto']}
                  tick={{ fontSize: 11, fill: '#51635a' }}
                  tickFormatter={(val: number) => `${formatNumber(val)} m²`}
                />
                <YAxis
                  type="number"
                  dataKey="precio_m2_usd"
                  name="Precio/m² (USD)"
                  scale="log"
                  domain={['auto', 'auto']}
                  tick={{ fontSize: 11, fill: '#51635a' }}
                  tickFormatter={(val: number) => `$${formatNumber(val, 0)}`}
                />
                <ZAxis range={[45, 45]} />
                <Tooltip content={<LogLogScatterTooltip />} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                {RIESGO_SERIES.map(({ key, label, color }) => (
                  <Scatter
                    key={key}
                    name={label}
                    data={scatterAnalysis.byRisk[key]}
                    fill={color}
                    fillOpacity={0.72}
                    isAnimationActive={false}
                  />
                ))}
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* 2. Matriz de Calor (barrio_localidad × banda_superficie) */}
      <section
        aria-label="Matriz de Calor por Localidad y Banda de Superficie"
        className="overflow-hidden rounded-xl border"
        style={{
          backgroundColor: 'var(--color-surface-card)',
          borderColor: 'var(--color-border)',
        }}
      >
        <div
          className="border-b px-4 py-3 sm:px-5"
          style={{
            backgroundColor: 'var(--color-surface-muted)',
            borderColor: 'var(--color-border)',
          }}
        >
          <h2 className="font-display text-base font-bold" style={{ color: 'var(--color-ink)' }}>
            Matriz de Calor: Localidad × Banda de Superficie
          </h2>
          <p className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>
            Concentración de oportunidades reales (% del segmento) y tamaño muestral por cruce.
            Deslizá horizontalmente en pantallas chicas.
          </p>
        </div>

        {heatMatrix.localidades.length === 0 ? (
          <div className="p-8 text-center text-sm" style={{ color: 'var(--color-ink-muted)' }}>
            No hay lotes suficientes para construir la matriz de calor con los filtros actuales.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[600px] w-full border-collapse text-xs sm:text-sm">
              <thead>
                <tr style={{ backgroundColor: 'var(--color-surface)' }}>
                  <th
                    scope="col"
                    className="sticky left-0 z-10 border-b px-3 py-2.5 text-left font-bold"
                    style={{
                      backgroundColor: 'var(--color-surface)',
                      borderColor: 'var(--color-border)',
                      color: 'var(--color-ink)',
                    }}
                  >
                    Localidad
                  </th>
                  {heatMatrix.bandas.map((banda) => (
                    <th
                      key={banda.banda_superficie}
                      scope="col"
                      className="border-b px-3 py-2.5 text-center font-bold whitespace-nowrap"
                      style={{
                        borderColor: 'var(--color-border)',
                        color: 'var(--color-ink)',
                      }}
                    >
                      {banda.banda_superficie}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {heatMatrix.localidades.map((loc) => (
                  <tr key={loc} className="border-b last:border-b-0" style={{ borderColor: 'var(--color-border)' }}>
                    <th
                      scope="row"
                      className="sticky left-0 z-10 px-3 py-2.5 text-left font-semibold whitespace-nowrap"
                      style={{
                        backgroundColor: 'var(--color-surface-card)',
                        color: 'var(--color-ink)',
                      }}
                    >
                      {loc}
                    </th>
                    {heatMatrix.bandas.map((banda) => {
                      const cell = heatMatrix.cells[loc]?.[banda.banda_superficie];
                      if (!cell) {
                        return (
                          <td
                            key={banda.banda_superficie}
                            className="px-3 py-2.5 text-center"
                            style={{ color: 'var(--color-ink-muted)' }}
                          >
                            —
                          </td>
                        );
                      }

                      const cellStyle = getHeatCellStyle(cell.pct_oportunidades);
                      return (
                        <td
                          key={banda.banda_superficie}
                          className="p-1.5 text-center"
                          title={`${loc} · ${banda.banda_superficie}: ${formatPercent(cell.pct_oportunidades, 1)} oportunidades (n=${cell.n})`}
                        >
                          <div
                            className="rounded-lg px-2 py-1.5"
                            style={cellStyle}
                          >
                            <span className="block font-display text-xs font-bold sm:text-sm">
                              {formatPercent(cell.pct_oportunidades, 0)}
                            </span>
                            <span className="block text-[11px] opacity-90">
                              (n={formatNumber(cell.n)})
                            </span>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 3 & 4. Simulador Rápido de Inversor + Tabla Accionable Top Oportunidades */}
      <section
        aria-label="Top Oportunidades para Visitar Primero"
        className="space-y-4 rounded-xl border p-4 sm:p-5"
        style={{
          backgroundColor: 'var(--color-surface-card)',
          borderColor: 'var(--color-border)',
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <TrendingDown
                aria-hidden="true"
                className="h-5 w-5"
                style={{ color: 'var(--color-brand-primary)' }}
              />
              <h2 className="font-display text-base font-bold" style={{ color: 'var(--color-ink)' }}>
                Top Oportunidades para Visitar Primero
              </h2>
            </div>
            <p className="mt-1 text-xs" style={{ color: 'var(--color-ink-muted)' }}>
              Regla fija obligatoria: Riesgo distinto de ALTO, pendiente ≤ 12° y descuento vs.
              segmento ≥ 20% (ordenado por mayor descuento).
            </p>
          </div>

          <span
            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--color-surface-muted)',
              borderColor: 'var(--color-border)',
              color: 'var(--color-brand-primary)',
            }}
          >
            <Filter aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Base elegible: {formatNumber(baseTopLotes.length)} lotes</span>
          </span>
        </div>

        {/* Simulador Rápido de Inversor */}
        <div
          className="rounded-xl border p-3.5 sm:p-4"
          style={{
            backgroundColor: 'var(--color-surface-muted)',
            borderColor: 'var(--color-border)',
          }}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <SlidersHorizontal
                aria-hidden="true"
                className="h-4 w-4"
                style={{ color: 'var(--color-brand-primary)' }}
              />
              <h3 className="font-display text-sm font-bold" style={{ color: 'var(--color-ink)' }}>
                Simulador Rápido de Inversor
              </h3>
            </div>

            {hasSimulatorFilters ? (
              <button
                type="button"
                onClick={resetSimulator}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors hover:opacity-85"
                style={{
                  backgroundColor: 'var(--color-surface-card)',
                  borderColor: 'var(--color-border)',
                  color: 'var(--color-ink)',
                }}
              >
                <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Reiniciar simulador</span>
              </button>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-center">
            <div className="md:col-span-6">
              <div className="mb-1 flex items-center justify-between gap-2 text-xs font-semibold">
                <label htmlFor="sim-presupuesto-max" style={{ color: 'var(--color-ink)' }}>
                  Presupuesto máximo (USD)
                </label>
                <span className="font-mono" style={{ color: 'var(--color-brand-primary)' }}>
                  {presupuestoMax !== null ? formatCurrencyUSD(presupuestoMax) : 'Sin tope'}
                </span>
              </div>
              <input
                id="sim-presupuesto-max"
                type="range"
                min={0}
                max={sliderMaxBudget}
                step={1000}
                value={effectiveSliderValue}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setPresupuestoMax(val >= sliderMaxBudget ? null : val);
                  setVisibleCount(TOP_OPORTUNIDADES_PAGE_SIZE);
                }}
                className="h-2 w-full cursor-pointer accent-[#1b4332]"
              />
            </div>

            <div className="flex flex-wrap gap-4 md:col-span-6 md:justify-end">
              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={soloConEscritura}
                  onChange={(e) => {
                    setSoloConEscritura(e.target.checked);
                    setVisibleCount(TOP_OPORTUNIDADES_PAGE_SIZE);
                  }}
                  className="h-4 w-4 rounded accent-[#1b4332]"
                />
                <span style={{ color: 'var(--color-ink)' }}>Con Escritura</span>
              </label>

              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={soloConAgua}
                  onChange={(e) => {
                    setSoloConAgua(e.target.checked);
                    setVisibleCount(TOP_OPORTUNIDADES_PAGE_SIZE);
                  }}
                  className="h-4 w-4 rounded accent-[#1b4332]"
                />
                <span style={{ color: 'var(--color-ink)' }}>Con Agua</span>
              </label>
            </div>
          </div>

          {/* KPI dinámico en tiempo real */}
          <p
            role="status"
            aria-live="polite"
            className="mt-3 rounded-lg border px-3 py-2 text-xs font-semibold sm:text-sm"
            style={{
              backgroundColor: 'var(--color-surface-card)',
              borderColor: 'var(--color-brand-secondary)',
              color: 'var(--color-brand-primary)',
            }}
          >
            Con tus filtros quedan {formatNumber(topOportunidades.length)}{' '}
            {topOportunidades.length === 1 ? 'lote apto' : 'lotes aptos'} en{' '}
            {formatNumber(localidadesCount)}{' '}
            {localidadesCount === 1 ? 'localidad' : 'localidades'}
          </p>
        </div>

        {/* Estado vacío */}
        {topOportunidades.length === 0 ? (
          <div
            className="rounded-xl border p-8 text-center"
            style={{
              backgroundColor: 'var(--color-surface)',
              borderColor: 'var(--color-border)',
            }}
          >
            <p className="font-display text-sm font-bold" style={{ color: 'var(--color-ink)' }}>
              Ningún lote cumple simultáneamente la regla de oportunidad y tu simulación.
            </p>
            <p className="mt-1 text-xs" style={{ color: 'var(--color-ink-muted)' }}>
              Ampliá el presupuesto máximo o relajá los requisitos de servicios/filtros globales.
            </p>
          </div>
        ) : (
          <>
            {/* Vista móvil tipo cards */}
            <div className="space-y-3 md:hidden" aria-label="Top oportunidades móvil">
              {visibleTopOportunidades.map((lote) => (
                <article
                  key={lote.id_registro}
                  className="rounded-xl border p-3.5"
                  style={{
                    backgroundColor: 'var(--color-surface)',
                    borderColor: 'var(--color-border)',
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p
                        className="text-[11px] font-semibold uppercase tracking-wide"
                        style={{ color: 'var(--color-ink-muted)' }}
                      >
                        {lote.id_registro} · {lote.barrio_localidad}
                      </p>
                      <h3
                        className="mt-0.5 font-display text-sm font-bold leading-snug"
                        style={{ color: 'var(--color-ink)' }}
                      >
                        {lote.titulo_publicacion || 'Lote en Sierras de Córdoba'}
                      </h3>
                    </div>
                    <RiesgoBadge riesgo={lote.riesgo_ambiental} />
                  </div>

                  <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs">
                    <div
                      className="rounded-lg p-2"
                      style={{ backgroundColor: 'var(--color-surface-card)' }}
                    >
                      <span className="block text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
                        Precio · Superficie
                      </span>
                      <span className="font-bold" style={{ color: 'var(--color-ink)' }}>
                        {formatCurrencyUSD(lote.precio_usd)} · {formatNumber(lote.superficie_m2)} m²
                      </span>
                    </div>
                    <div
                      className="rounded-lg p-2"
                      style={{ backgroundColor: 'var(--color-surface-card)' }}
                    >
                      <span className="block text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
                        US$/m² · Desc. seg.
                      </span>
                      <span className="font-bold" style={{ color: 'var(--color-audit-ok)' }}>
                        {formatCurrencyUSD(lote.precio_m2_usd, 1)} ·{' '}
                        {formatPercent(lote.descuento_vs_segmento_pct, 1)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <span
                      className="rounded-md border px-2 py-0.5 text-[11px] font-medium"
                      style={{
                        backgroundColor: 'var(--color-surface-card)',
                        borderColor: 'var(--color-border)',
                        color: 'var(--color-ink-muted)',
                      }}
                    >
                      {lote.banda_superficie}
                    </span>
                    <ServicePill service="agua" available={lote.tiene_agua} />
                    <ServicePill service="luz" available={lote.tiene_luz} />
                    <ServicePill service="escritura" available={lote.tiene_escritura} />
                  </div>

                  <div
                    className="mt-3 flex flex-wrap items-center gap-2 border-t pt-2.5"
                    style={{ borderColor: 'var(--color-border)' }}
                  >
                    <SafeLink
                      href={lote.url_publicacion}
                      ariaLabel={`Ver aviso de ${lote.id_registro}`}
                      fallbackText="Sin aviso"
                      className="border border-[var(--color-brand-primary)] bg-[var(--color-brand-primary)] !text-white hover:opacity-90"
                    >
                      Ver aviso
                    </SafeLink>
                    <SafeLink
                      href={lote.url_google_maps}
                      ariaLabel={`Maps de ${lote.id_registro}`}
                      fallbackText="Sin Maps"
                      className="border border-[var(--color-border)] bg-[var(--color-surface-card)]"
                    >
                      Maps
                    </SafeLink>
                    <button
                      type="button"
                      onClick={() => onOpenFicha(lote.id_registro)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors hover:opacity-85"
                      style={{
                        backgroundColor: 'var(--color-surface-card)',
                        borderColor: 'var(--color-border)',
                        color: 'var(--color-ink)',
                      }}
                    >
                      <FileText aria-hidden="true" className="h-4 w-4" />
                      <span>Ficha</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>

            {/* Vista escritorio tabla con scroll horizontal controlado */}
            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-[960px] w-full border-collapse text-left text-xs sm:text-sm">
                <thead>
                  <tr
                    className="border-b"
                    style={{
                      backgroundColor: 'var(--color-surface-muted)',
                      borderColor: 'var(--color-border)',
                      color: 'var(--color-ink)',
                    }}
                  >
                    <th scope="col" className="px-3 py-2.5 font-bold">
                      ID
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-bold">
                      Publicación
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-bold">
                      Localidad
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-bold">
                      Banda
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right font-bold">
                      Precio USD
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right font-bold">
                      Sup. m²
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right font-bold">
                      US$/m²
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right font-bold">
                      Desc. seg.
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-bold">
                      Riesgo
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-bold">
                      Servicios
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-bold">
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visibleTopOportunidades.map((lote) => (
                    <tr
                      key={lote.id_registro}
                      className="border-b transition-colors hover:bg-[var(--color-surface)]"
                      style={{ borderColor: 'var(--color-border)' }}
                    >
                      <td
                        className="px-3 py-2.5 font-mono text-xs font-semibold whitespace-nowrap"
                        style={{ color: 'var(--color-ink-muted)' }}
                      >
                        {lote.id_registro}
                      </td>
                      <td className="max-w-[220px] px-3 py-2.5 font-semibold" style={{ color: 'var(--color-ink)' }}>
                        <span className="line-clamp-2">
                          {lote.titulo_publicacion || 'Lote en Sierras de Córdoba'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap" style={{ color: 'var(--color-ink)' }}>
                        {lote.barrio_localidad}
                      </td>
                      <td
                        className="px-3 py-2.5 text-xs whitespace-nowrap"
                        style={{ color: 'var(--color-ink-muted)' }}
                      >
                        {lote.banda_superficie}
                      </td>
                      <td
                        className="px-3 py-2.5 text-right font-semibold whitespace-nowrap"
                        style={{ color: 'var(--color-ink)' }}
                      >
                        {formatCurrencyUSD(lote.precio_usd)}
                      </td>
                      <td
                        className="px-3 py-2.5 text-right whitespace-nowrap"
                        style={{ color: 'var(--color-ink)' }}
                      >
                        {formatNumber(lote.superficie_m2)} m²
                      </td>
                      <td
                        className="px-3 py-2.5 text-right whitespace-nowrap"
                        style={{ color: 'var(--color-ink)' }}
                      >
                        {formatCurrencyUSD(lote.precio_m2_usd, 1)}
                      </td>
                      <td
                        className="px-3 py-2.5 text-right font-bold whitespace-nowrap"
                        style={{ color: 'var(--color-audit-ok)' }}
                      >
                        {formatPercent(lote.descuento_vs_segmento_pct, 1)}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <RiesgoBadge riesgo={lote.riesgo_ambiental} />
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap gap-1">
                          <ServicePill service="agua" available={lote.tiene_agua} />
                          <ServicePill service="luz" available={lote.tiene_luz} />
                          <ServicePill service="escritura" available={lote.tiene_escritura} />
                        </div>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <SafeLink
                            href={lote.url_publicacion}
                            ariaLabel={`Ver aviso de ${lote.id_registro}`}
                            fallbackText="Sin aviso"
                            className="border border-[var(--color-brand-primary)] bg-[var(--color-brand-primary)] !text-white hover:opacity-90"
                          >
                            Ver aviso
                          </SafeLink>
                          <SafeLink
                            href={lote.url_google_maps}
                            ariaLabel={`Maps de ${lote.id_registro}`}
                            fallbackText="Sin Maps"
                            className="border border-[var(--color-border)] bg-[var(--color-surface)]"
                          >
                            Maps
                          </SafeLink>
                          <button
                            type="button"
                            onClick={() => onOpenFicha(lote.id_registro)}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors hover:opacity-85"
                            style={{
                              backgroundColor: 'var(--color-surface-muted)',
                              borderColor: 'var(--color-border)',
                              color: 'var(--color-ink)',
                            }}
                          >
                            <FileText aria-hidden="true" className="h-4 w-4" />
                            <span>Ficha</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Paginación por lotes */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-xs font-medium" style={{ color: 'var(--color-ink-muted)' }}>
                Mostrando {formatNumber(visibleTopOportunidades.length)} de{' '}
                {formatNumber(topOportunidades.length)} oportunidades
              </p>
              {visibleTopOportunidades.length < topOportunidades.length ? (
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + TOP_OPORTUNIDADES_PAGE_SIZE)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold transition-colors hover:opacity-85 sm:text-sm"
                  style={{
                    backgroundColor: 'var(--color-surface-muted)',
                    borderColor: 'var(--color-border)',
                    color: 'var(--color-ink)',
                  }}
                >
                  Mostrar más (
                  {formatNumber(
                    Math.min(
                      TOP_OPORTUNIDADES_PAGE_SIZE,
                      topOportunidades.length - visibleTopOportunidades.length
                    )
                  )}{' '}
                  más)
                </button>
              ) : null}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
