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
import {
  Compass,
  GitCompareArrows,
  Info,
  MessageSquareWarning,
  Sigma,
  Star,
  Wrench,
} from 'lucide-react';
import type {
  LocalidadResumen,
  Lote,
  MetricaResumen,
  RiesgoAmbiental,
} from '../../types/campar';
import { formatNumber, formatPercent, sanitizeTopicLabel } from '../../utils/parse';
import {
  groupByLocalidad,
  median,
  pearson,
  skewness,
  spearman,
} from '../../utils/stats';

export interface DemandaEdaViewProps {
  lotesFiltrados: Lote[];
  allLotes: Lote[];
  estrellas: MetricaResumen[];
  quejas: MetricaResumen[];
  infraestructura: MetricaResumen[];
}

const RIESGO_LEVELS: RiesgoAmbiental[] = ['BAJO', 'MEDIO', 'ALTO'];

const RIESGO_META: Record<RiesgoAmbiental, { label: string; color: string }> = {
  BAJO: { label: 'Riesgo BAJO', color: '#16a34a' },
  MEDIO: { label: 'Riesgo MEDIO', color: '#eab308' },
  ALTO: { label: 'Riesgo ALTO', color: '#dc2626' },
};

interface CorrelationSpec {
  key: string;
  label: string;
  extract: (lote: Lote) => number | null;
}

const CORRELATION_VARIABLES: CorrelationSpec[] = [
  { key: 'superficie_m2', label: 'superficie_m2', extract: (l) => l.superficie_m2 },
  {
    key: 'pendiente_media_grados',
    label: 'pendiente_media_grados',
    extract: (l) => l.pendiente_media_grados,
  },
  { key: 'campings_5km', label: 'campings_5km', extract: (l) => l.campings_5km },
  { key: 'distancia_rio_m', label: 'distancia_rio_m', extract: (l) => l.distancia_rio_m },
  {
    key: 'ndvi_sombra_verano',
    label: 'ndvi_sombra_verano',
    extract: (l) => l.ndvi_sombra_verano,
  },
  { key: 'nps_proxy_zona', label: 'nps_proxy_zona', extract: (l) => l.nps_proxy_zona },
  { key: 'score_servicios', label: 'score_servicios', extract: (l) => l.score_servicios },
  {
    key: 'tiene_escritura',
    label: 'tiene_escritura',
    extract: (l) => (l.tiene_escritura ? 1 : 0),
  },
];

function formatDecimal(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

function formatStarLabel(item: MetricaResumen): string {
  const source = item.metrica_nombre || item.titulo;
  const match = source.match(/([1-5])/);
  if (match) return `${match[1]} ★`;
  return source || item.id_registro;
}

function extractStarOrder(item: MetricaResumen): number {
  const source = `${item.metrica_nombre} ${item.titulo}`;
  const match = source.match(/([1-5])/);
  return match ? Number(match[1]) : 99;
}

interface QuadrantTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: LocalidadResumen }>;
}

function QuadrantBubbleTooltip({ active, payload }: QuadrantTooltipProps) {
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
          NPS proxy mediano: <strong>{formatNumber(item.mediana_nps_proxy_zona, 1)}</strong>
        </p>
        <p>
          NDVI sombra mediano: <strong>{formatDecimal(item.mediana_ndvi_sombra_verano, 2)}</strong>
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

interface GlobalChartRow {
  id: string;
  label: string;
  cantidad: number;
  porcentaje: number;
}

interface GlobalBarTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: GlobalChartRow }>;
  unitLabel: string;
}

function GlobalMetricTooltip({ active, payload, unitLabel }: GlobalBarTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0].payload;

  return (
    <div
      className="max-w-xs rounded-lg border px-3 py-2 text-xs shadow-md"
      style={{
        backgroundColor: 'var(--color-surface-card)',
        borderColor: 'var(--color-border)',
        color: 'var(--color-ink)',
      }}
    >
      <p className="font-bold">{row.label}</p>
      <div className="mt-1 space-y-0.5">
        <p>
          Porcentaje: <strong>{formatPercent(row.porcentaje, 1)}</strong>
        </p>
        <p>
          Cantidad ({unitLabel}): <strong>{formatNumber(row.cantidad)}</strong>
        </p>
      </div>
    </div>
  );
}

interface CorrelationRow {
  variable: string;
  spearman: number;
  pearson: number;
  n: number;
}

interface CorrelationTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: CorrelationRow }>;
}

function CorrelationTooltip({ active, payload }: CorrelationTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0].payload;

  return (
    <div
      className="rounded-lg border px-3 py-2 text-xs shadow-md"
      style={{
        backgroundColor: 'var(--color-surface-card)',
        borderColor: 'var(--color-border)',
        color: 'var(--color-ink)',
      }}
    >
      <p className="font-mono font-bold">{row.variable}</p>
      <div className="mt-1 space-y-0.5">
        <p>
          Spearman (ρ): <strong>{formatDecimal(row.spearman, 3)}</strong>
        </p>
        <p>
          Pearson (r): <strong>{formatDecimal(row.pearson, 3)}</strong>
        </p>
        <p style={{ color: 'var(--color-ink-muted)' }}>Muestra válida: n = {formatNumber(row.n)}</p>
      </div>
    </div>
  );
}

/**
 * Vista 4 de Datos EDA: Demanda Turística y Sustento EDA.
 * Incluye aviso obligatorio de alcance Sierras de Córdoba, matriz de 4 cuadrantes por localidad,
 * 3 gráficos globales desconectados de filtros locales y bloque metodológico calculado en vivo.
 */
export function DemandaEdaView({
  lotesFiltrados,
  allLotes,
  estrellas,
  quejas,
  infraestructura,
}: DemandaEdaViewProps) {
  // 1. Matriz de Cuadrantes Turísticos por Localidad (sensible a filtros locales)
  const { localidades, medianNps, medianNdvi, bubbleByRisk, quadrants } = useMemo(() => {
    const grouped = groupByLocalidad(lotesFiltrados);
    const medNps = median(grouped.map((l) => l.mediana_nps_proxy_zona));
    const medNdvi = median(grouped.map((l) => l.mediana_ndvi_sombra_verano));

    const byRisk: Record<RiesgoAmbiental, LocalidadResumen[]> = {
      BAJO: [],
      MEDIO: [],
      ALTO: [],
    };
    const q1: string[] = [];
    const q2: string[] = [];
    const q3: string[] = [];
    const q4: string[] = [];

    for (const loc of grouped) {
      byRisk[loc.riesgo_predominante].push(loc);
      const highNps = loc.mediana_nps_proxy_zona >= medNps;
      const highNdvi = loc.mediana_ndvi_sombra_verano >= medNdvi;

      if (highNps && highNdvi) q1.push(loc.barrio_localidad);
      else if (!highNps && highNdvi) q2.push(loc.barrio_localidad);
      else if (highNps && !highNdvi) q3.push(loc.barrio_localidad);
      else q4.push(loc.barrio_localidad);
    }

    return {
      localidades: grouped,
      medianNps: medNps,
      medianNdvi: medNdvi,
      bubbleByRisk: byRisk,
      quadrants: [
        {
          id: 'q1',
          title: 'Cuadrante I: Alta demanda · Alta sombra',
          subtitle: 'NPS ≥ mediana y NDVI ≥ mediana (Zona ideal)',
          localidades: q1,
          tone: 'var(--color-risk-low)',
        },
        {
          id: 'q2',
          title: 'Cuadrante II: Baja demanda · Alta sombra',
          subtitle: 'NPS < mediana y NDVI ≥ mediana (Potencial natural)',
          localidades: q2,
          tone: 'var(--color-brand-secondary)',
        },
        {
          id: 'q3',
          title: 'Cuadrante III: Alta demanda · Baja sombra',
          subtitle: 'NPS ≥ mediana y NDVI < mediana (Demanda expuesta)',
          localidades: q3,
          tone: 'var(--color-brand-accent)',
        },
        {
          id: 'q4',
          title: 'Cuadrante IV: Baja demanda · Baja sombra',
          subtitle: 'NPS < mediana y NDVI < mediana (Menor atractivo)',
          localidades: q4,
          tone: 'var(--color-ink-muted)',
        },
      ],
    };
  }, [lotesFiltrados]);

  // 2. 3 Gráficos Globales (desconectados de filtros locales)
  const estrellasData = useMemo<GlobalChartRow[]>(() => {
    return [...estrellas]
      .sort((a, b) => extractStarOrder(a) - extractStarOrder(b))
      .map((item) => ({
        id: item.id_registro,
        label: formatStarLabel(item),
        cantidad: item.metrica_cantidad,
        porcentaje: item.metrica_porcentaje,
      }));
  }, [estrellas]);

  const quejasData = useMemo<GlobalChartRow[]>(() => {
    return [...quejas]
      .sort((a, b) => b.metrica_porcentaje - a.metrica_porcentaje || b.metrica_cantidad - a.metrica_cantidad)
      .map((item) => ({
        id: item.id_registro,
        label:
          sanitizeTopicLabel(item.metrica_nombre) ||
          sanitizeTopicLabel(item.titulo) ||
          item.id_registro,
        cantidad: item.metrica_cantidad,
        porcentaje: item.metrica_porcentaje,
      }));
  }, [quejas]);

  const infraData = useMemo<GlobalChartRow[]>(() => {
    return [...infraestructura]
      .sort((a, b) => b.metrica_porcentaje - a.metrica_porcentaje || b.metrica_cantidad - a.metrica_cantidad)
      .map((item) => ({
        id: item.id_registro,
        label: item.metrica_nombre || item.titulo || item.id_registro,
        cantidad: item.metrica_cantidad,
        porcentaje: item.metrica_porcentaje,
      }));
  }, [infraestructura]);

  // 3. Bloque Metodológico calculado en vivo sobre `allLotes` (datos.lotes)
  const skewMetrics = useMemo(() => {
    const preciosUsd = allLotes
      .map((l) => l.precio_usd)
      .filter((v) => Number.isFinite(v) && v > 0);
    const preciosM2 = allLotes
      .map((l) => l.precio_m2_usd)
      .filter((v) => Number.isFinite(v) && v > 0);
    const logPreciosM2 = preciosM2.map((v) => Math.log(v));

    const skewUsd = skewness(preciosUsd);
    const skewM2 = skewness(preciosM2);
    const skewLogM2 = skewness(logPreciosM2);
    const maxAbs = Math.max(Math.abs(skewUsd), Math.abs(skewM2), Math.abs(skewLogM2), 1);

    return {
      n: preciosM2.length,
      items: [
        {
          key: 'precio_usd',
          label: 'precio_usd',
          description: 'Precio total publicado en USD (cola derecha pronunciada)',
          skew: skewUsd,
          barPct: (Math.abs(skewUsd) / maxAbs) * 100,
          color: '#dc2626',
        },
        {
          key: 'precio_m2_usd',
          label: 'precio_m2_usd',
          description: 'Precio unitario US$/m² (asimetría por lotes chicos y premium)',
          skew: skewM2,
          barPct: (Math.abs(skewM2) / maxAbs) * 100,
          color: '#d97706',
        },
        {
          key: 'log(precio_m2_usd)',
          label: 'log(precio_m2_usd)',
          description: 'Escala logarítmica objetivo del modelo ML (cercana a simetría)',
          skew: skewLogM2,
          barPct: (Math.abs(skewLogM2) / maxAbs) * 100,
          color: '#16a34a',
        },
      ],
    };
  }, [allLotes]);

  const correlationRows = useMemo<CorrelationRow[]>(() => {
    return CORRELATION_VARIABLES.map((spec) => {
      const xs: number[] = [];
      const ys: number[] = [];

      for (const lote of allLotes) {
        const xVal = spec.extract(lote);
        if (xVal !== null && Number.isFinite(xVal) && Number.isFinite(lote.precio_m2_usd)) {
          xs.push(xVal);
          ys.push(lote.precio_m2_usd);
        }
      }

      return {
        variable: spec.label,
        spearman: spearman(xs, ys),
        pearson: pearson(xs, ys),
        n: xs.length,
      };
    });
  }, [allLotes]);

  return (
    <div className="space-y-6">
      {/* Banner superior obligatorio */}
      <div
        role="note"
        aria-label="Aviso de alcance global Sierras de Córdoba"
        className="flex items-start gap-3 rounded-xl border p-4 text-sm shadow-xs"
        style={{
          backgroundColor: 'var(--color-brand-accent-soft)',
          borderColor: 'var(--color-brand-accent)',
          color: 'var(--color-ink)',
        }}
      >
        <Info
          aria-hidden="true"
          className="mt-0.5 h-5 w-5 shrink-0"
          style={{ color: 'var(--color-brand-accent)' }}
        />
        <div>
          <p className="font-display text-sm font-bold">
            Alcance de indicadores globales (Sierras de Córdoba)
          </p>
          <p className="mt-0.5 text-xs sm:text-sm">
            Las estrellas, tópicos de queja y porcentajes globales aplican a nivel Sierras de
            Córdoba y no cambian con los filtros de localidad.
          </p>
        </div>
      </div>

      {/* 1. Matriz de Cuadrantes de Oportunidad Turística */}
      <section
        aria-label="Matriz de Cuadrantes de Oportunidad Turística"
        className="space-y-4 rounded-xl border p-4 sm:p-5"
        style={{
          backgroundColor: 'var(--color-surface-card)',
          borderColor: 'var(--color-border)',
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Compass
                aria-hidden="true"
                className="h-5 w-5"
                style={{ color: 'var(--color-brand-primary)' }}
              />
              <h2 className="font-display text-base font-bold" style={{ color: 'var(--color-ink)' }}>
                Matriz de Cuadrantes de Oportunidad Turística
              </h2>
            </div>
            <p className="mt-1 text-xs" style={{ color: 'var(--color-ink-muted)' }}>
              Burbujas por localidad ({formatNumber(localidades.length)} localidades filtradas): X ={' '}
              <span className="font-mono">nps_proxy_zona</span> mediano, Y ={' '}
              <span className="font-mono">ndvi_sombra_verano</span> mediano, tamaño ={' '}
              <span className="font-mono">n</span>, color = riesgo ambiental predominante.
            </p>
          </div>

          {localidades.length > 0 ? (
            <div className="flex flex-wrap gap-2 text-xs">
              <span
                className="rounded-full border px-2.5 py-1 font-semibold"
                style={{
                  backgroundColor: 'var(--color-surface-muted)',
                  borderColor: 'var(--color-border)',
                  color: 'var(--color-ink)',
                }}
              >
                Mediana NPS: <strong>{formatNumber(medianNps, 1)}</strong>
              </span>
              <span
                className="rounded-full border px-2.5 py-1 font-semibold"
                style={{
                  backgroundColor: 'var(--color-surface-muted)',
                  borderColor: 'var(--color-border)',
                  color: 'var(--color-ink)',
                }}
              >
                Mediana NDVI: <strong>{formatDecimal(medianNdvi, 2)}</strong>
              </span>
            </div>
          ) : null}
        </div>

        {localidades.length === 0 ? (
          <div className="py-10 text-center text-sm" style={{ color: 'var(--color-ink-muted)' }}>
            No hay localidades filtradas para construir la matriz de cuadrantes turísticos.
          </div>
        ) : (
          <>
            <div className="h-[340px] w-full sm:h-[380px]">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 24, right: 24, bottom: 20, left: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#dce3da" />
                  <XAxis
                    type="number"
                    dataKey="mediana_nps_proxy_zona"
                    name="NPS proxy zona (mediano)"
                    domain={['auto', 'auto']}
                    tick={{ fontSize: 11, fill: '#51635a' }}
                    tickFormatter={(val: number) => formatNumber(val, 0)}
                  />
                  <YAxis
                    type="number"
                    dataKey="mediana_ndvi_sombra_verano"
                    name="NDVI sombra verano (mediano)"
                    domain={['auto', 'auto']}
                    tick={{ fontSize: 11, fill: '#51635a' }}
                    tickFormatter={(val: number) => formatDecimal(val, 2)}
                  />
                  <ZAxis type="number" dataKey="n" range={[80, 520]} name="Lotes (n)" />
                  <Tooltip content={<QuadrantBubbleTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <ReferenceLine
                    x={medianNps}
                    stroke="#1b4332"
                    strokeDasharray="5 4"
                    strokeWidth={2}
                    label={{
                      value: `Mediana NPS (${formatNumber(medianNps, 1)})`,
                      position: 'top',
                      fill: '#1b4332',
                      fontSize: 11,
                      fontWeight: 700,
                    }}
                  />
                  <ReferenceLine
                    y={medianNdvi}
                    stroke="#2d6a4f"
                    strokeDasharray="5 4"
                    strokeWidth={2}
                    label={{
                      value: `Mediana NDVI (${formatDecimal(medianNdvi, 2)})`,
                      position: 'insideTopRight',
                      fill: '#2d6a4f',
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
                      fillOpacity={0.78}
                      isAnimationActive={false}
                    />
                  ))}
                </ScatterChart>
              </ResponsiveContainer>
            </div>

            {/* Leyenda explícita de los 4 cuadrantes */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {quadrants.map((q) => (
                <div
                  key={q.id}
                  className="rounded-xl border p-3 text-xs"
                  style={{
                    backgroundColor: 'var(--color-surface)',
                    borderColor: 'var(--color-border)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display font-bold" style={{ color: 'var(--color-ink)' }}>
                      {q.title}
                    </h3>
                    <span
                      className="rounded-full px-2 py-0.5 text-[11px] font-bold text-white"
                      style={{ backgroundColor: q.tone }}
                    >
                      {formatNumber(q.localidades.length)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
                    {q.subtitle}
                  </p>
                  <p className="mt-1.5 font-medium" style={{ color: 'var(--color-ink)' }}>
                    {q.localidades.length > 0 ? q.localidades.join(', ') : 'Sin localidades en este cuadrante'}
                  </p>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {/* 2. Tres Gráficos Globales (Desconectados de filtros locales) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* 2A. Columnas: Distribución de Estrellas Google Maps */}
        <section
          aria-label="Distribución de Estrellas Google Maps (Global)"
          className="flex flex-col rounded-xl border p-4 sm:p-5"
          style={{
            backgroundColor: 'var(--color-surface-card)',
            borderColor: 'var(--color-border)',
          }}
        >
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Star
                  aria-hidden="true"
                  className="h-5 w-5"
                  style={{ color: 'var(--color-brand-accent)' }}
                />
                <h2 className="font-display text-base font-bold" style={{ color: 'var(--color-ink)' }}>
                  Distribución de Estrellas Google Maps
                </h2>
              </div>
              <p className="mt-0.5 text-xs" style={{ color: 'var(--color-ink-muted)' }}>
                Voz del turista (<span className="font-mono">voz_turista_estrellas</span>).
              </p>
            </div>
            <span
              className="rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
              style={{
                backgroundColor: 'var(--color-surface-muted)',
                borderColor: 'var(--color-border)',
                color: 'var(--color-brand-primary)',
              }}
            >
              Global · Sierras de Córdoba
            </span>
          </div>

          {estrellasData.length === 0 ? (
            <div className="py-10 text-center text-sm" style={{ color: 'var(--color-ink-muted)' }}>
              No hay registros de calificación por estrellas disponibles.
            </div>
          ) : (
            <>
              <div className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={estrellasData} margin={{ top: 10, right: 12, left: 0, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#dce3da" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#14211b' }} />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fontSize: 11, fill: '#51635a' }}
                      tickFormatter={(val: number) => `${val}%`}
                    />
                    <Tooltip content={<GlobalMetricTooltip unitLabel="reseñas" />} />
                    <Bar
                      dataKey="porcentaje"
                      name="% Reseñas"
                      fill="#d97706"
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {estrellasData.map((row) => (
                  <span
                    key={row.id}
                    className="rounded-lg border px-2.5 py-1 text-xs"
                    style={{
                      backgroundColor: 'var(--color-surface)',
                      borderColor: 'var(--color-border)',
                      color: 'var(--color-ink)',
                    }}
                  >
                    <strong>{row.label}</strong>: {formatPercent(row.porcentaje, 1)} (
                    {formatNumber(row.cantidad)})
                  </span>
                ))}
              </div>
            </>
          )}
        </section>

        {/* 2B. Barras Horizontales: Top Quejas de Turistas */}
        <section
          aria-label="Top Quejas de Turistas (Global)"
          className="flex flex-col rounded-xl border p-4 sm:p-5"
          style={{
            backgroundColor: 'var(--color-surface-card)',
            borderColor: 'var(--color-border)',
          }}
        >
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <MessageSquareWarning
                  aria-hidden="true"
                  className="h-5 w-5"
                  style={{ color: 'var(--color-risk-high)' }}
                />
                <h2 className="font-display text-base font-bold" style={{ color: 'var(--color-ink)' }}>
                  Top Quejas de Turistas (NLP)
                </h2>
              </div>
              <p className="mt-0.5 text-xs" style={{ color: 'var(--color-ink-muted)' }}>
                Tópicos negativos en reseñas (<span className="font-mono">topico_queja_gmaps</span>).
              </p>
            </div>
            <span
              className="rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
              style={{
                backgroundColor: 'var(--color-surface-muted)',
                borderColor: 'var(--color-border)',
                color: 'var(--color-brand-primary)',
              }}
            >
              Global · Sierras de Córdoba
            </span>
          </div>

          {quejasData.length === 0 ? (
            <div className="py-10 text-center text-sm" style={{ color: 'var(--color-ink-muted)' }}>
              No hay tópicos de queja NLP disponibles.
            </div>
          ) : (
            <>
              <div style={{ height: Math.max(220, quejasData.length * 46) }} className="w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={quejasData}
                    layout="vertical"
                    margin={{ top: 8, right: 18, left: 8, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#dce3da" horizontal={false} />
                    <XAxis
                      type="number"
                      domain={[0, 100]}
                      tick={{ fontSize: 11, fill: '#51635a' }}
                      tickFormatter={(val: number) => `${val}%`}
                    />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={160}
                      tick={{ fontSize: 11, fill: '#14211b' }}
                    />
                    <Tooltip content={<GlobalMetricTooltip unitLabel="menciones" />} />
                    <Bar
                      dataKey="porcentaje"
                      name="% Quejas"
                      fill="#dc2626"
                      radius={[0, 4, 4, 0]}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <ul className="mt-3 space-y-1.5 text-xs">
                {quejasData.map((row) => (
                  <li
                    key={row.id}
                    className="flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5"
                    style={{
                      backgroundColor: 'var(--color-surface)',
                      borderColor: 'var(--color-border)',
                      color: 'var(--color-ink)',
                    }}
                  >
                    <span className="font-medium">{row.label}</span>
                    <span className="shrink-0 font-mono font-bold">
                      {formatPercent(row.porcentaje, 1)} ({formatNumber(row.cantidad)})
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>

      {/* 2C. Barras Horizontales: Infraestructura Real Declarada */}
      <section
        aria-label="Infraestructura Real Declarada (Global)"
        className="rounded-xl border p-4 sm:p-5"
        style={{
          backgroundColor: 'var(--color-surface-card)',
          borderColor: 'var(--color-border)',
        }}
      >
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Wrench
                aria-hidden="true"
                className="h-5 w-5"
                style={{ color: 'var(--color-brand-primary)' }}
              />
              <h2 className="font-display text-base font-bold" style={{ color: 'var(--color-ink)' }}>
                Infraestructura Real Declarada
              </h2>
            </div>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--color-ink-muted)' }}>
              Cobertura global declarada en avisos (<span className="font-mono">infraestructura_lote</span>).
            </p>
          </div>
          <span
            className="rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
            style={{
              backgroundColor: 'var(--color-surface-muted)',
              borderColor: 'var(--color-border)',
              color: 'var(--color-brand-primary)',
            }}
          >
            Global · Sierras de Córdoba
          </span>
        </div>

        {infraData.length === 0 ? (
          <div className="py-10 text-center text-sm" style={{ color: 'var(--color-ink-muted)' }}>
            No hay métricas globales de infraestructura disponibles.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-center">
            <div
              style={{ height: Math.max(220, infraData.length * 44) }}
              className="w-full lg:col-span-8"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={infraData}
                  layout="vertical"
                  margin={{ top: 8, right: 20, left: 8, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#dce3da" horizontal={false} />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    tick={{ fontSize: 11, fill: '#51635a' }}
                    tickFormatter={(val: number) => `${val}%`}
                  />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={165}
                    tick={{ fontSize: 11, fill: '#14211b' }}
                  />
                  <Tooltip content={<GlobalMetricTooltip unitLabel="lotes" />} />
                  <Bar
                    dataKey="porcentaje"
                    name="% Lotes"
                    fill="#1b4332"
                    radius={[0, 4, 4, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <ul className="space-y-1.5 text-xs lg:col-span-4">
              {infraData.map((row) => (
                <li
                  key={row.id}
                  className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2"
                  style={{
                    backgroundColor: 'var(--color-surface)',
                    borderColor: 'var(--color-border)',
                    color: 'var(--color-ink)',
                  }}
                >
                  <span className="font-medium">{row.label}</span>
                  <span className="shrink-0 font-mono font-bold">
                    {formatPercent(row.porcentaje, 1)} ({formatNumber(row.cantidad)})
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* 3. Bloque Metodológico: Por qué Mediana y Por qué un Modelo No Lineal */}
      <section
        aria-label="Bloque Metodológico: Por qué Mediana y Por qué un Modelo No Lineal"
        className="space-y-5 rounded-xl border p-4 sm:p-5"
        style={{
          backgroundColor: 'var(--color-surface-card)',
          borderColor: 'var(--color-border)',
        }}
      >
        <div>
          <h2 className="font-display text-lg font-bold" style={{ color: 'var(--color-ink)' }}>
            Por qué Mediana y Por qué un Modelo No Lineal
          </h2>
          <p className="mt-1 text-xs sm:text-sm" style={{ color: 'var(--color-ink-muted)' }}>
            Sustento estadístico calculado en vivo sobre los {formatNumber(allLotes.length)} lotes
            del dataset EDA (independiente de filtros locales).
          </p>
        </div>

        {/* 3A. Tarjeta de Asimetría (Skewness) */}
        <div
          aria-label="Asimetría de precios y transformación logarítmica"
          className="rounded-xl border p-4"
          style={{
            backgroundColor: 'var(--color-surface)',
            borderColor: 'var(--color-border)',
          }}
        >
          <div className="mb-3 flex items-center gap-2">
            <Sigma
              aria-hidden="true"
              className="h-5 w-5"
              style={{ color: 'var(--color-brand-primary)' }}
            />
            <h3 className="font-display text-sm font-bold" style={{ color: 'var(--color-ink)' }}>
              Asimetría (Skewness en vivo): precios en USD vs. escala logarítmica
            </h3>
          </div>

          {skewMetrics.n < 3 ? (
            <p className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>
              Se requieren al menos 3 lotes con precios válidos para calcular la asimetría muestral.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {skewMetrics.items.map((item) => (
                  <div
                    key={item.key}
                    className="rounded-xl border p-3.5"
                    style={{
                      backgroundColor: 'var(--color-surface-card)',
                      borderColor: 'var(--color-border)',
                    }}
                  >
                    <p
                      className="font-mono text-xs font-bold"
                      style={{ color: 'var(--color-ink-muted)' }}
                    >
                      {item.label}
                    </p>
                    <p
                      className="mt-1 font-display text-2xl font-extrabold"
                      style={{ color: item.color }}
                    >
                      {formatDecimal(item.skew, 2)}
                    </p>
                    <div
                      className="mt-2 h-2 w-full overflow-hidden rounded-full"
                      style={{ backgroundColor: 'var(--color-surface-muted)' }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(4, item.barPct)}%`,
                          backgroundColor: item.color,
                        }}
                      />
                    </div>
                    <p className="mt-2 text-xs" style={{ color: 'var(--color-ink-muted)' }}>
                      {item.description}
                    </p>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs leading-relaxed" style={{ color: 'var(--color-ink-muted)' }}>
                La fuerte asimetría positiva en <strong className="font-mono">precio_usd</strong> y{' '}
                <strong className="font-mono">precio_m2_usd</strong> desplaza el promedio hacia
                arriba por lotes atípicos de alto valor; por eso el EDA reporta la{' '}
                <strong>mediana</strong> como referencia robusta y el modelo ML predice{' '}
                <strong className="font-mono">log(precio_m2_usd)</strong>, cuya asimetría cae cerca
                de cero.
              </p>
            </>
          )}
        </div>

        {/* 3B. Gráfico comparativo de Correlaciones Spearman vs Pearson en vivo */}
        <div
          aria-label="Correlaciones en vivo Spearman vs Pearson"
          className="rounded-xl border p-4"
          style={{
            backgroundColor: 'var(--color-surface)',
            borderColor: 'var(--color-border)',
          }}
        >
          <div className="mb-3 flex items-center gap-2">
            <GitCompareArrows
              aria-hidden="true"
              className="h-5 w-5"
              style={{ color: 'var(--color-brand-primary)' }}
            />
            <h3 className="font-display text-sm font-bold" style={{ color: 'var(--color-ink)' }}>
              Correlación contra precio_m2_usd: Spearman (ρ) vs. Pearson (r) en vivo
            </h3>
          </div>

          {allLotes.length < 2 ? (
            <p className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>
              Se requieren al menos 2 lotes válidos para calcular correlaciones en vivo.
            </p>
          ) : (
            <>
              <div className="overflow-x-auto pb-1">
                <div style={{ minWidth: 560, height: 320 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={correlationRows}
                      margin={{ top: 12, right: 16, left: 4, bottom: 64 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#dce3da" vertical={false} />
                      <XAxis
                        dataKey="variable"
                        interval={0}
                        angle={-25}
                        textAnchor="end"
                        height={72}
                        tick={{ fontSize: 11, fill: '#14211b' }}
                      />
                      <YAxis
                        domain={[-1, 1]}
                        tick={{ fontSize: 11, fill: '#51635a' }}
                        tickFormatter={(val: number) => formatDecimal(val, 1)}
                      />
                      <ReferenceLine y={0} stroke="#51635a" strokeWidth={1} />
                      <Tooltip content={<CorrelationTooltip />} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar
                        dataKey="spearman"
                        name="Spearman (ρ)"
                        fill="#1b4332"
                        radius={[3, 3, 0, 0]}
                        isAnimationActive={false}
                      />
                      <Bar
                        dataKey="pearson"
                        name="Pearson (r)"
                        fill="#d97706"
                        radius={[3, 3, 0, 0]}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {correlationRows.map((row) => (
                  <div
                    key={row.variable}
                    className="rounded-lg border px-2.5 py-2 text-xs"
                    style={{
                      backgroundColor: 'var(--color-surface-card)',
                      borderColor: 'var(--color-border)',
                    }}
                  >
                    <p
                      className="truncate font-mono text-[11px] font-bold"
                      style={{ color: 'var(--color-ink)' }}
                      title={row.variable}
                    >
                      {row.variable}
                    </p>
                    <p className="mt-0.5 text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
                      ρ: <strong style={{ color: 'var(--color-brand-primary)' }}>{formatDecimal(row.spearman, 2)}</strong>{' '}
                      · r: <strong style={{ color: 'var(--color-brand-accent)' }}>{formatDecimal(row.pearson, 2)}</strong>
                    </p>
                  </div>
                ))}
              </div>

              <p className="mt-3 text-xs leading-relaxed" style={{ color: 'var(--color-ink-muted)' }}>
                Las diferencias entre <strong>Spearman (ρ)</strong> y <strong>Pearson (r)</strong>{' '}
                en relaciones no lineales (como <span className="font-mono">nps_proxy_zona</span> y{' '}
                <span className="font-mono">superficie_m2</span>), junto con la correlación lineal
                débil de variables espaciales como <span className="font-mono">campings_5km</span>,
                demuestran que una regresión lineal simple subestima la estructura del mercado y
                justifican el <strong>ensamble de árboles no lineal (Producto 2)</strong>.
              </p>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
