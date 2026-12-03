import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { AlertTriangle, Compass, Droplets, Mountain, ShieldAlert } from 'lucide-react';
import { RiesgoBadge } from '../../components/Badges';
import type { LocalidadResumen, Lote, RiesgoAmbiental, ValleRiesgoResumen } from '../../types/campar';
import { formatCurrencyUSD, formatNumber, formatPercent } from '../../utils/parse';
import { groupByLocalidad, groupByValleRiesgo } from '../../utils/stats';

export interface RiesgoServiciosViewProps {
  lotes: Lote[];
}

const RIESGO_LEVELS: RiesgoAmbiental[] = ['BAJO', 'MEDIO', 'ALTO'];

const RIESGO_META: Record<RiesgoAmbiental, { label: string; color: string }> = {
  BAJO: { label: 'Riesgo BAJO', color: '#16a34a' },
  MEDIO: { label: 'Riesgo MEDIO', color: '#eab308' },
  ALTO: { label: 'Riesgo ALTO', color: '#dc2626' },
};

interface LocalidadTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: LocalidadResumen }>;
}

function RiskBarTooltip({ active, payload }: LocalidadTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;

  return (
    <div
      className="rounded-lg border px-3 py-2 text-xs shadow-md"
      style={{
        backgroundColor: 'var(--color-surface-card)',
        borderColor: 'var(--color-border)',
        color: 'var(--color-ink)',
      }}
    >
      <p className="font-bold">{item.barrio_localidad}</p>
      <p style={{ color: 'var(--color-ink-muted)' }}>Total: {formatNumber(item.n)} lotes</p>
      <div className="mt-1 space-y-0.5">
        <p style={{ color: '#15803d' }}>BAJO: {formatNumber(item.riesgo_bajo)}</p>
        <p style={{ color: '#b45309' }}>MEDIO: {formatNumber(item.riesgo_medio)}</p>
        <p style={{ color: '#b91c1c' }}>ALTO: {formatNumber(item.riesgo_alto)}</p>
      </div>
    </div>
  );
}

function SlopeBubbleTooltip({ active, payload }: LocalidadTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;

  return (
    <div
      className="rounded-lg border px-3 py-2 text-xs shadow-md"
      style={{
        backgroundColor: 'var(--color-surface-card)',
        borderColor: 'var(--color-border)',
        color: 'var(--color-ink)',
      }}
    >
      <p className="font-bold">{item.barrio_localidad}</p>
      <p style={{ color: 'var(--color-ink-muted)' }}>{item.valle_corredor}</p>
      <div className="mt-1 space-y-0.5">
        <p>
          Pendiente mediana: <strong>{formatNumber(item.mediana_pendiente_grados, 1)}°</strong>
        </p>
        <p>
          Mediana precio/m²: <strong>{formatCurrencyUSD(item.mediana_precio_m2_usd, 1)}/m²</strong>
        </p>
        <p>
          Muestra: <strong>n = {formatNumber(item.n)}</strong> lotes
        </p>
        <p>
          Riesgo predominante: <strong>{item.riesgo_predominante}</strong>
        </p>
      </div>
    </div>
  );
}

function ServicesBarTooltip({ active, payload }: LocalidadTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;

  return (
    <div
      className="rounded-lg border px-3 py-2 text-xs shadow-md"
      style={{
        backgroundColor: 'var(--color-surface-card)',
        borderColor: 'var(--color-border)',
        color: 'var(--color-ink)',
      }}
    >
      <p className="font-bold">{item.barrio_localidad}</p>
      <p style={{ color: 'var(--color-ink-muted)' }}>Muestra: n = {formatNumber(item.n)} lotes</p>
      <div className="mt-1 space-y-0.5">
        <p>Agua: <strong>{formatPercent(item.pct_agua, 1)}</strong></p>
        <p>Luz: <strong>{formatPercent(item.pct_luz, 1)}</strong></p>
        <p>Escritura: <strong>{formatPercent(item.pct_escritura, 1)}</strong></p>
      </div>
    </div>
  );
}

/**
 * Vista 3 de Datos EDA: Riesgo, Relieve y Servicios.
 * Incluye barras apiladas de riesgo por localidad con callout de exclusión ALTO,
 * burbujas Pendiente vs. Precio con referencia en 12°, barras agrupadas de servicios (0–100%)
 * y cruce comparativo Valle × Riesgo Ambiental.
 */
export function RiesgoServiciosView({ lotes }: RiesgoServiciosViewProps) {
  const localidades = useMemo(() => groupByLocalidad(lotes), [lotes]);

  const riesgoAltoSummary = useMemo(() => {
    const altos = lotes.filter((l) => l.riesgo_ambiental === 'ALTO');
    const affectedLocalities = Array.from(
      new Set(altos.map((l) => l.barrio_localidad).filter(Boolean))
    );
    const pct = lotes.length > 0 ? (altos.length / lotes.length) * 100 : 0;
    return {
      count: altos.length,
      pct,
      affectedLocalities,
    };
  }, [lotes]);

  const bubbleByRisk = useMemo(() => {
    const grouped: Record<RiesgoAmbiental, LocalidadResumen[]> = {
      BAJO: [],
      MEDIO: [],
      ALTO: [],
    };
    for (const loc of localidades) {
      grouped[loc.riesgo_predominante].push(loc);
    }
    return grouped;
  }, [localidades]);

  const valleRiesgoRows = useMemo(() => {
    const raw = groupByValleRiesgo(lotes);
    const byValle = new Map<
      string,
      {
        valle_corredor: string;
        total: number;
        byRiesgo: Partial<Record<RiesgoAmbiental, ValleRiesgoResumen>>;
      }
    >();

    for (const item of raw) {
      let row = byValle.get(item.valle_corredor);
      if (!row) {
        row = { valle_corredor: item.valle_corredor, total: 0, byRiesgo: {} };
        byValle.set(item.valle_corredor, row);
      }
      row.total += item.n;
      row.byRiesgo[item.riesgo_ambiental] = item;
    }

    return Array.from(byValle.values()).sort((a, b) =>
      a.valle_corredor.localeCompare(b.valle_corredor, 'es')
    );
  }, [lotes]);

  const chartMinWidth = Math.max(480, localidades.length * 72);

  return (
    <div className="space-y-6">
      {/* 1. Barras Apiladas de Riesgo por Localidad + Callout ALTO */}
      <section
        aria-label="Riesgo Ambiental por Localidad"
        className="space-y-4 rounded-xl border p-4 sm:p-5"
        style={{
          backgroundColor: 'var(--color-surface-card)',
          borderColor: 'var(--color-border)',
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <ShieldAlert
                aria-hidden="true"
                className="h-5 w-5"
                style={{ color: 'var(--color-brand-primary)' }}
              />
              <h2 className="font-display text-base font-bold" style={{ color: 'var(--color-ink)' }}>
                Distribución de Riesgo Ambiental por Localidad
              </h2>
            </div>
            <p className="mt-1 text-xs" style={{ color: 'var(--color-ink-muted)' }}>
              Cantidad de lotes por nivel de riesgo ambiental (BAJO, MEDIO, ALTO) en cada localidad.
            </p>
          </div>
        </div>

        {/* Callout destacando lotes en riesgo ALTO excluidos */}
        <div
          role="note"
          className="flex items-start gap-3 rounded-xl border p-3.5 text-xs sm:text-sm"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--color-risk-high) 10%, var(--color-surface-card))',
            borderColor: 'color-mix(in srgb, var(--color-risk-high) 40%, var(--color-border))',
            color: 'var(--color-ink)',
          }}
        >
          <AlertTriangle
            aria-hidden="true"
            className="mt-0.5 h-5 w-5 shrink-0"
            style={{ color: 'var(--color-risk-high)' }}
          />
          <div>
            <p className="font-bold">
              {formatNumber(riesgoAltoSummary.count)}{' '}
              {riesgoAltoSummary.count === 1 ? 'lote en riesgo ALTO' : 'lotes en riesgo ALTO'} (
              {formatPercent(riesgoAltoSummary.pct, 1)} del recorte) excluidos de la shortlist
              operativa
            </p>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--color-ink-muted)' }}>
              {riesgoAltoSummary.count === 0
                ? 'No hay lotes clasificados en riesgo ALTO bajo los filtros globales vigentes.'
                : `Zonas con riesgo alto detectado: ${riesgoAltoSummary.affectedLocalities.join(', ')}.`}
            </p>
          </div>
        </div>

        {localidades.length === 0 ? (
          <div className="py-10 text-center text-sm" style={{ color: 'var(--color-ink-muted)' }}>
            No hay lotes para graficar el riesgo ambiental por localidad.
          </div>
        ) : (
          <div className="overflow-x-auto pb-1">
            <div style={{ minWidth: chartMinWidth, height: 320 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={localidades} margin={{ top: 10, right: 16, left: 4, bottom: 52 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#dce3da" vertical={false} />
                  <XAxis
                    dataKey="barrio_localidad"
                    interval={0}
                    angle={-25}
                    textAnchor="end"
                    height={64}
                    tick={{ fontSize: 11, fill: '#14211b' }}
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#51635a' }} allowDecimals={false} />
                  <Tooltip content={<RiskBarTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar
                    dataKey="riesgo_bajo"
                    name="Riesgo BAJO"
                    stackId="riesgo"
                    fill="#16a34a"
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="riesgo_medio"
                    name="Riesgo MEDIO"
                    stackId="riesgo"
                    fill="#eab308"
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="riesgo_alto"
                    name="Riesgo ALTO"
                    stackId="riesgo"
                    fill="#dc2626"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </section>

      {/* 2. Burbujas Pendiente vs. Precio por Localidad con ReferenceLine en 12° */}
      <section
        aria-label="Burbujas Pendiente vs. Precio por Localidad"
        className="rounded-xl border p-4 sm:p-5"
        style={{
          backgroundColor: 'var(--color-surface-card)',
          borderColor: 'var(--color-border)',
        }}
      >
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Mountain
                aria-hidden="true"
                className="h-5 w-5"
                style={{ color: 'var(--color-brand-primary)' }}
              />
              <h2 className="font-display text-base font-bold" style={{ color: 'var(--color-ink)' }}>
                Pendiente vs. Precio/m² por Localidad (Burbujas)
              </h2>
            </div>
            <p className="mt-1 text-xs" style={{ color: 'var(--color-ink-muted)' }}>
              X = Mediana de pendiente (°), Y = Mediana US$/m², tamaño = cantidad de lotes (n), color
              = riesgo ambiental predominante. Línea vertical en 12° marca el límite operativo apto.
            </p>
          </div>
        </div>

        {localidades.length === 0 ? (
          <div className="py-10 text-center text-sm" style={{ color: 'var(--color-ink-muted)' }}>
            No hay localidades para mostrar en el gráfico de burbujas.
          </div>
        ) : (
          <div className="h-[330px] w-full sm:h-[360px]">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 24, right: 20, bottom: 16, left: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#dce3da" />
                <XAxis
                  type="number"
                  dataKey="mediana_pendiente_grados"
                  name="Pendiente mediana (°)"
                  domain={[0, (dataMax: number) => Math.max(15, Math.ceil(dataMax + 2))]}
                  tick={{ fontSize: 11, fill: '#51635a' }}
                  tickFormatter={(val: number) => `${formatNumber(val, 0)}°`}
                />
                <YAxis
                  type="number"
                  dataKey="mediana_precio_m2_usd"
                  name="Mediana US$/m²"
                  tick={{ fontSize: 11, fill: '#51635a' }}
                  tickFormatter={(val: number) => `$${formatNumber(val, 0)}`}
                />
                <ZAxis type="number" dataKey="n" range={[80, 520]} name="Lotes (n)" />
                <Tooltip content={<SlopeBubbleTooltip />} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <ReferenceLine
                  x={12}
                  stroke="#dc2626"
                  strokeDasharray="5 4"
                  strokeWidth={2}
                  label={{
                    value: 'Límite apto 12°',
                    position: 'top',
                    fill: '#dc2626',
                    fontSize: 11,
                    fontWeight: 700,
                  }}
                />
                {RIESGO_LEVELS.map((level) => (
                  <Scatter
                    key={level}
                    name={RIESGO_META[level].label}
                    data={bubbleByRisk[level]}
                    fill={RIESGO_META[level].color}
                    fillOpacity={0.75}
                    isAnimationActive={false}
                  />
                ))}
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* 3. Barras AGRUPADAS de Servicios Reales por Localidad (0% - 100%, nunca apiladas) */}
      <section
        aria-label="Servicios Reales por Localidad"
        className="rounded-xl border p-4 sm:p-5"
        style={{
          backgroundColor: 'var(--color-surface-card)',
          borderColor: 'var(--color-border)',
        }}
      >
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Droplets
                aria-hidden="true"
                className="h-5 w-5"
                style={{ color: 'var(--color-brand-primary)' }}
              />
              <h2 className="font-display text-base font-bold" style={{ color: 'var(--color-ink)' }}>
                Servicios Reales por Localidad (% Agua, % Luz, % Escritura)
              </h2>
            </div>
            <p className="mt-1 text-xs" style={{ color: 'var(--color-ink-muted)' }}>
              Barras agrupadas en escala 0%–100% independientes por atributo (no acumulativas).
            </p>
          </div>
        </div>

        {localidades.length === 0 ? (
          <div className="py-10 text-center text-sm" style={{ color: 'var(--color-ink-muted)' }}>
            No hay datos de servicios disponibles con los filtros actuales.
          </div>
        ) : (
          <div className="overflow-x-auto pb-1">
            <div style={{ minWidth: chartMinWidth, height: 320 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={localidades} margin={{ top: 10, right: 16, left: 4, bottom: 52 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#dce3da" vertical={false} />
                  <XAxis
                    dataKey="barrio_localidad"
                    interval={0}
                    angle={-25}
                    textAnchor="end"
                    height={64}
                    tick={{ fontSize: 11, fill: '#14211b' }}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fontSize: 11, fill: '#51635a' }}
                    tickFormatter={(val: number) => `${val}%`}
                  />
                  <Tooltip content={<ServicesBarTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar
                    dataKey="pct_agua"
                    name="% Agua"
                    fill="#0284c7"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="pct_luz"
                    name="% Luz"
                    fill="#d97706"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="pct_escritura"
                    name="% Escritura"
                    fill="#1b4332"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </section>

      {/* 4. Cruce Valle × Riesgo Ambiental */}
      <section
        aria-label="Cruce Valle × Riesgo Ambiental"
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
          <div className="flex items-center gap-2">
            <Compass
              aria-hidden="true"
              className="h-4 w-4"
              style={{ color: 'var(--color-brand-primary)' }}
            />
            <h2 className="font-display text-base font-bold" style={{ color: 'var(--color-ink)' }}>
              Cruce Valle × Riesgo Ambiental
            </h2>
          </div>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--color-ink-muted)' }}>
            Comparativa de cantidad de lotes (n) y mediana de precio/m² por corredor y nivel de
            riesgo.
          </p>
        </div>

        {valleRiesgoRows.length === 0 ? (
          <div className="p-8 text-center text-sm" style={{ color: 'var(--color-ink-muted)' }}>
            No hay lotes para construir el cruce Valle × Riesgo Ambiental.
          </div>
        ) : (
          <>
            {/* Móvil: tarjetas comparativas por valle */}
            <div className="space-y-3 p-4 md:hidden">
              {valleRiesgoRows.map((row) => (
                <article
                  key={row.valle_corredor}
                  className="rounded-xl border p-3.5"
                  style={{
                    backgroundColor: 'var(--color-surface)',
                    borderColor: 'var(--color-border)',
                  }}
                >
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-bold" style={{ color: 'var(--color-ink)' }}>
                      {row.valle_corredor}
                    </h3>
                    <span className="text-xs font-semibold" style={{ color: 'var(--color-ink-muted)' }}>
                      Total: {formatNumber(row.total)} lotes
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {RIESGO_LEVELS.map((level) => {
                      const cell = row.byRiesgo[level];
                      return (
                        <div
                          key={level}
                          className="rounded-lg border p-2 text-center"
                          style={{
                            backgroundColor: 'var(--color-surface-card)',
                            borderColor: 'var(--color-border)',
                          }}
                        >
                          <div className="mb-1 flex justify-center">
                            <RiesgoBadge riesgo={level} />
                          </div>
                          {cell ? (
                            <>
                              <p className="text-xs font-bold" style={{ color: 'var(--color-ink)' }}>
                                {formatCurrencyUSD(cell.mediana_precio_m2_usd, 1)}/m²
                              </p>
                              <p className="text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
                                n = {formatNumber(cell.n)}
                              </p>
                            </>
                          ) : (
                            <p className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>
                              —
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </article>
              ))}
            </div>

            {/* Escritorio: tabla comparativa con scroll horizontal controlado */}
            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-[640px] w-full border-collapse text-left text-sm">
                <thead>
                  <tr
                    className="border-b"
                    style={{
                      backgroundColor: 'var(--color-surface)',
                      borderColor: 'var(--color-border)',
                      color: 'var(--color-ink)',
                    }}
                  >
                    <th scope="col" className="px-4 py-3 font-bold">
                      Valle / Corredor
                    </th>
                    {RIESGO_LEVELS.map((level) => (
                      <th key={level} scope="col" className="px-4 py-3 text-center font-bold">
                        <RiesgoBadge riesgo={level} />
                      </th>
                    ))}
                    <th scope="col" className="px-4 py-3 text-right font-bold">
                      Total lotes
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {valleRiesgoRows.map((row) => (
                    <tr
                      key={row.valle_corredor}
                      className="border-b last:border-b-0"
                      style={{ borderColor: 'var(--color-border)' }}
                    >
                      <th
                        scope="row"
                        className="px-4 py-3 font-semibold"
                        style={{ color: 'var(--color-ink)' }}
                      >
                        {row.valle_corredor}
                      </th>
                      {RIESGO_LEVELS.map((level) => {
                        const cell = row.byRiesgo[level];
                        return (
                          <td key={level} className="px-4 py-3 text-center">
                            {cell ? (
                              <div>
                                <span
                                  className="block font-display font-bold"
                                  style={{ color: 'var(--color-ink)' }}
                                >
                                  {formatCurrencyUSD(cell.mediana_precio_m2_usd, 1)}/m²
                                </span>
                                <span
                                  className="text-xs"
                                  style={{ color: 'var(--color-ink-muted)' }}
                                >
                                  n = {formatNumber(cell.n)} ({formatPercent((cell.n / row.total) * 100, 1)})
                                </span>
                              </div>
                            ) : (
                              <span style={{ color: 'var(--color-ink-muted)' }}>—</span>
                            )}
                          </td>
                        );
                      })}
                      <td
                        className="px-4 py-3 text-right font-mono font-bold"
                        style={{ color: 'var(--color-ink)' }}
                      >
                        {formatNumber(row.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
