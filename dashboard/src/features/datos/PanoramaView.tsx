import { memo, useEffect, useMemo, useState } from 'react';
import L from 'leaflet';
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertOctagon,
  Calendar,
  DollarSign,
  FileCheck2,
  FileText,
  Layers,
  MapPin,
  Sparkles,
} from 'lucide-react';
import { RiesgoBadge, ServicePill } from '../../components/Badges';
import { KpiCard } from '../../components/KpiCard';
import { SafeLink } from '../../components/SafeLink';
import type { LocalidadResumen, Lote, RiesgoAmbiental } from '../../types/campar';
import { formatCurrencyUSD, formatNumber, formatPercent } from '../../utils/parse';
import { groupByLocalidad, median } from '../../utils/stats';

export interface PanoramaViewProps {
  lotes: Lote[];
  totalLotes: number;
  onOpenFicha: (id: string) => void;
}

const DEFAULT_CENTER: [number, number] = [-31.45, -64.5];
const DEFAULT_ZOOM = 9;

const RIESGO_COLOR: Record<RiesgoAmbiental, { fill: string; stroke: string }> = {
  BAJO: { fill: '#16a34a', stroke: '#15803d' },
  MEDIO: { fill: '#eab308', stroke: '#b45309' },
  ALTO: { fill: '#dc2626', stroke: '#b91c1c' },
};

const ETL_FUNNEL_STAGES = [
  { etapa: '1. Crudo ML', count: 1200, pct: 100 },
  { etapa: '2. Precio USD válido', count: 1178, pct: 98.2 },
  { etapa: '3. Superficie [500–20.000 m²]', count: 927, pct: 77.2 },
  { etapa: '4. Precio/m² válido', count: 918, pct: 76.5 },
  { etapa: '5. Deduplicado', count: 894, pct: 74.5 },
];

type MappableLote = Lote & { lat: number; lon: number };

function isMappableLote(lote: Lote): lote is MappableLote {
  return (
    lote.lat !== null &&
    lote.lon !== null &&
    Number.isFinite(lote.lat) &&
    Number.isFinite(lote.lon)
  );
}

function computeRadius(superficieM2: number): number {
  if (!Number.isFinite(superficieM2) || superficieM2 <= 0) return 5;
  const clamped = Math.min(Math.max(superficieM2, 500), 20000);
  const ratio = (clamped - 500) / (20000 - 500);
  return Math.round((5 + ratio * 10) * 10) / 10;
}

function getMaxFechaCorte(lotes: Lote[]): string | null {
  let latest: string | null = null;
  let latestTime = -Infinity;

  for (const lote of lotes) {
    const raw = lote.fecha_extraccion.trim();
    if (!raw) continue;
    const parsedTime = Date.parse(raw);
    if (Number.isFinite(parsedTime)) {
      if (parsedTime > latestTime) {
        latestTime = parsedTime;
        latest = raw;
      }
    } else if (!latest || raw > latest) {
      latest = raw;
    }
  }

  return latest;
}

function PanoramaMapBounds({ mappableLotes }: { mappableLotes: MappableLote[] }) {
  const map = useMap();
  const boundsKey = useMemo(
    () => mappableLotes.map((l) => `${l.id_registro}:${l.lat}:${l.lon}`).join('|'),
    [mappableLotes]
  );

  useEffect(() => {
    if (mappableLotes.length === 0) {
      map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
      return;
    }
    if (mappableLotes.length === 1) {
      map.setView([mappableLotes[0].lat, mappableLotes[0].lon], 13);
      return;
    }
    const bounds = L.latLngBounds(
      mappableLotes.map((l) => [l.lat, l.lon] as [number, number])
    );
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [32, 32], maxZoom: 13 });
    }
  }, [boundsKey, mappableLotes, map]);

  return null;
}

interface RankingItem extends LocalidadResumen {
  labelWithN: string;
  isSmallSample: boolean;
}

interface RankingTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: RankingItem }>;
}

function RankingTooltip({ active, payload }: RankingTooltipProps) {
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
      <p className="mt-1">
        Mediana: <strong>{formatCurrencyUSD(item.mediana_precio_m2_usd, 1)}/m²</strong>
      </p>
      <p>
        Muestra: <strong>n = {formatNumber(item.n)}</strong> lotes
      </p>
      {item.isSmallSample ? (
        <p className="mt-1 font-semibold" style={{ color: 'var(--color-brand-accent)' }}>
          Muestra chica (n &lt; 20)
        </p>
      ) : null}
    </div>
  );
}

interface PanoramaMapProps {
  mappableLotes: MappableLote[];
  onOpenFicha: (id: string) => void;
}

const PanoramaMap = memo(function PanoramaMap({ mappableLotes, onOpenFicha }: PanoramaMapProps) {
  const [activeLoteId, setActiveLoteId] = useState<string | null>(null);

  const activeLote = useMemo(
    () =>
      activeLoteId
        ? mappableLotes.find((l) => l.id_registro === activeLoteId) ?? null
        : null,
    [activeLoteId, mappableLotes]
  );

  return (
    <section
      aria-label="Mapa de Oferta y Riesgo"
      className="overflow-hidden rounded-xl border lg:col-span-7"
      style={{
        backgroundColor: 'var(--color-surface-card)',
        borderColor: 'var(--color-border)',
      }}
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3"
        style={{
          backgroundColor: 'var(--color-surface-muted)',
          borderColor: 'var(--color-border)',
        }}
      >
        <div>
          <h2
            className="flex items-center gap-1.5 font-display text-sm font-bold"
            style={{ color: 'var(--color-ink)' }}
          >
            <MapPin
              aria-hidden="true"
              className="h-4 w-4"
              style={{ color: 'var(--color-brand-primary)' }}
            />
            Mapa de Oferta y Riesgo
          </h2>
          <p className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>
            {formatNumber(mappableLotes.length)} lotes georreferenciados · radio ∝ superficie
          </p>
        </div>

        <div
          className="flex items-center gap-3 text-xs font-semibold"
          style={{ color: 'var(--color-ink)' }}
        >
          <span className="inline-flex items-center gap-1">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: RIESGO_COLOR.BAJO.fill }}
            />
            BAJO
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: RIESGO_COLOR.MEDIO.fill }}
            />
            MEDIO
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: RIESGO_COLOR.ALTO.fill }}
            />
            ALTO
          </span>
        </div>
      </div>

      <div className="h-[380px] w-full sm:h-[440px]">
        <MapContainer
          center={DEFAULT_CENTER}
          zoom={DEFAULT_ZOOM}
          scrollWheelZoom
          preferCanvas={true}
          className="h-full w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <PanoramaMapBounds mappableLotes={mappableLotes} />
          {mappableLotes.map((lote) => {
            const colors = RIESGO_COLOR[lote.riesgo_ambiental] ?? RIESGO_COLOR.MEDIO;
            const radius = computeRadius(lote.superficie_m2);

            return (
              <CircleMarker
                key={lote.id_registro}
                center={[lote.lat, lote.lon]}
                radius={radius}
                pathOptions={{
                  color: colors.stroke,
                  fillColor: colors.fill,
                  fillOpacity: 0.65,
                  weight: 1.5,
                }}
                eventHandlers={{
                  click: () => setActiveLoteId(lote.id_registro),
                }}
              />
            );
          })}
          {activeLote ? (
            <Popup
              key={activeLote.id_registro}
              position={[activeLote.lat, activeLote.lon]}
              maxWidth={300}
              minWidth={230}
              eventHandlers={{
                remove: () =>
                  setActiveLoteId((curr) =>
                    curr === activeLote.id_registro ? null : curr
                  ),
              }}
            >
              <div className="space-y-2 text-left" style={{ color: 'var(--color-ink)' }}>
                <div className="flex items-center justify-between gap-2">
                  <RiesgoBadge riesgo={activeLote.riesgo_ambiental} />
                  <span
                    className="font-mono text-[11px]"
                    style={{ color: 'var(--color-ink-muted)' }}
                  >
                    {activeLote.id_registro}
                  </span>
                </div>
                <div>
                  <p
                    className="text-xs font-semibold"
                    style={{ color: 'var(--color-ink-muted)' }}
                  >
                    {activeLote.barrio_localidad} · {activeLote.valle_corredor}
                  </p>
                  <h3 className="text-sm font-bold leading-snug">
                    {activeLote.titulo_publicacion || 'Lote en Sierras de Córdoba'}
                  </h3>
                </div>
                <div
                  className="grid grid-cols-3 gap-1.5 rounded-lg p-2 text-xs"
                  style={{ backgroundColor: 'var(--color-surface-muted)' }}
                >
                  <div>
                    <span
                      className="block text-[10px]"
                      style={{ color: 'var(--color-ink-muted)' }}
                    >
                      Precio
                    </span>
                    <strong>{formatCurrencyUSD(activeLote.precio_usd)}</strong>
                  </div>
                  <div>
                    <span
                      className="block text-[10px]"
                      style={{ color: 'var(--color-ink-muted)' }}
                    >
                      Sup.
                    </span>
                    <strong>{formatNumber(activeLote.superficie_m2)} m²</strong>
                  </div>
                  <div>
                    <span
                      className="block text-[10px]"
                      style={{ color: 'var(--color-ink-muted)' }}
                    >
                      USD/m²
                    </span>
                    <strong>{formatCurrencyUSD(activeLote.precio_m2_usd, 1)}</strong>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  <ServicePill service="agua" available={activeLote.tiene_agua} />
                  <ServicePill service="luz" available={activeLote.tiene_luz} />
                  <ServicePill service="escritura" available={activeLote.tiene_escritura} />
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <SafeLink
                    href={activeLote.url_publicacion}
                    ariaLabel={`Ver publicación de ${activeLote.titulo_publicacion || activeLote.id_registro}`}
                    fallbackText="Sin publicación"
                    className="!px-2.5 !py-1.5 !text-xs border border-[var(--color-brand-primary)] bg-[var(--color-brand-primary)] !text-white hover:opacity-90"
                  >
                    Ver publicación
                  </SafeLink>
                  <button
                    type="button"
                    onClick={() => onOpenFicha(activeLote.id_registro)}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors hover:opacity-85"
                    style={{
                      backgroundColor: 'var(--color-surface-muted)',
                      borderColor: 'var(--color-border)',
                      color: 'var(--color-ink)',
                    }}
                  >
                    <FileText aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>Ver ficha</span>
                  </button>
                </div>
              </div>
            </Popup>
          ) : null}
        </MapContainer>
      </div>
    </section>
  );
});

/**
 * Vista 1 of Sección 2 (`Datos EDA`): Market Panorama with 6 mandatory KPIs,
 * offer & risk Leaflet map (`fillOpacity = 0.65`), locality median ranking with `n`,
 * and 5-stage ETL quality funnel.
 */
export function PanoramaView({ lotes, totalLotes, onOpenFicha }: PanoramaViewProps) {
  const kpis = useMemo(() => {
    const uniqueIds = new Set<string>();
    let opSegmentoCount = 0;
    let escrituraCount = 0;
    let riesgoAltoCount = 0;

    for (const lote of lotes) {
      uniqueIds.add(lote.id_registro);
      if (lote.es_oportunidad_segmento) opSegmentoCount++;
      if (lote.tiene_escritura) escrituraCount++;
      if (lote.riesgo_ambiental === 'ALTO') riesgoAltoCount++;
    }

    const total = lotes.length;
    const medianaPrecioM2 = total > 0 ? median(lotes.map((l) => l.precio_m2_usd)) : null;
    const pctOportunidades = total > 0 ? (opSegmentoCount / total) * 100 : null;
    const pctEscritura = total > 0 ? (escrituraCount / total) * 100 : null;
    const pctRiesgoAlto = total > 0 ? (riesgoAltoCount / total) * 100 : 0;
    const fechaCorte = getMaxFechaCorte(lotes);

    return {
      lotesEvaluados: uniqueIds.size,
      medianaPrecioM2,
      opSegmentoCount,
      pctOportunidades,
      escrituraCount,
      pctEscritura,
      riesgoAltoCount,
      pctRiesgoAlto,
      fechaCorte,
    };
  }, [lotes]);

  const mappableLotes = useMemo(() => lotes.filter(isMappableLote), [lotes]);

  const rankingData = useMemo<RankingItem[]>(() => {
    return groupByLocalidad(lotes).map((loc) => ({
      ...loc,
      isSmallSample: loc.n < 20,
      labelWithN: `${loc.barrio_localidad} (n=${loc.n})`,
    }));
  }, [lotes]);

  const chartHeight = Math.max(280, rankingData.length * 40 + 40);

  return (
    <div className="space-y-6">
      {/* 6 KPIs obligatorios */}
      <section aria-label="Indicadores clave del panorama de mercado">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          <KpiCard
            title="Lotes Válidos Evaluados"
            value={formatNumber(kpis.lotesEvaluados)}
            subtitle={`Sobre ${formatNumber(totalLotes)} registros en Datos`}
            icon={<Layers className="h-5 w-5" />}
          />

          <KpiCard
            title="Precio/m² Mediano"
            value={
              kpis.medianaPrecioM2 !== null
                ? `${formatCurrencyUSD(kpis.medianaPrecioM2, 1)}/m²`
                : '—'
            }
            subtitle="Mediana robusta"
            icon={<DollarSign className="h-5 w-5" />}
          />

          <KpiCard
            title="% Oportunidades Reales (Segmento)"
            value={
              kpis.pctOportunidades !== null ? formatPercent(kpis.pctOportunidades, 1) : '—'
            }
            subtitle={`${formatNumber(kpis.opSegmentoCount)} de ${formatNumber(lotes.length)} lotes`}
            icon={<Sparkles className="h-5 w-5" />}
            tone="success"
          />

          <KpiCard
            title="% Con Escritura Real"
            value={kpis.pctEscritura !== null ? formatPercent(kpis.pctEscritura, 1) : '—'}
            subtitle={`${formatNumber(kpis.escrituraCount)} de ${formatNumber(lotes.length)} con escritura`}
            icon={<FileCheck2 className="h-5 w-5" />}
          />

          <KpiCard
            title="Lotes Excluidos por Riesgo ALTO"
            value={formatNumber(kpis.riesgoAltoCount)}
            subtitle={`${formatPercent(kpis.pctRiesgoAlto, 1)} del recorte actual`}
            icon={<AlertOctagon className="h-5 w-5" />}
            tone={kpis.riesgoAltoCount > 0 ? 'danger' : 'default'}
          />

          <KpiCard
            title="Fecha de Corte"
            value={kpis.fechaCorte ?? '—'}
            subtitle="Corte transversal, no serie temporal"
            icon={<Calendar className="h-5 w-5" />}
            tone="warning"
          />
        </div>
      </section>

      {/* Mapa de Oferta y Riesgo + Ranking de Localidades */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Mapa Leaflet */}
        <PanoramaMap mappableLotes={mappableLotes} onOpenFicha={onOpenFicha} />

        {/* Ranking de Localidades */}
        <section
          aria-label="Ranking de Localidades por Mediana USD/m²"
          className="flex flex-col overflow-hidden rounded-xl border lg:col-span-5"
          style={{
            backgroundColor: 'var(--color-surface-card)',
            borderColor: 'var(--color-border)',
          }}
        >
          <div
            className="border-b px-4 py-3"
            style={{
              backgroundColor: 'var(--color-surface-muted)',
              borderColor: 'var(--color-border)',
            }}
          >
            <h2 className="font-display text-sm font-bold" style={{ color: 'var(--color-ink)' }}>
              Ranking de Localidades (Mediana USD/m²)
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs" style={{ color: 'var(--color-ink-muted)' }}>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: '#1b4332' }} />
                Muestra sólida (n ≥ 20)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: '#d97706' }} />
                Muestra chica (n &lt; 20)
              </span>
            </div>
          </div>

          <div className="flex-1 p-4">
            {rankingData.length === 0 ? (
              <div className="py-12 text-center text-sm" style={{ color: 'var(--color-ink-muted)' }}>
                No hay localidades para mostrar con los filtros actuales.
              </div>
            ) : (
              <div className="max-h-[400px] overflow-y-auto pr-1">
                <div style={{ width: '100%', height: chartHeight }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={rankingData}
                      layout="vertical"
                      margin={{ top: 8, right: 56, left: 8, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#dce3da" horizontal={false} />
                      <XAxis
                        type="number"
                        tick={{ fontSize: 11, fill: '#51635a' }}
                        tickFormatter={(val: number) => `$${formatNumber(val, 0)}`}
                      />
                      <YAxis
                        type="category"
                        dataKey="labelWithN"
                        width={150}
                        tick={{ fontSize: 11, fill: '#14211b' }}
                      />
                      <Tooltip content={<RankingTooltip />} />
                      <Bar
                        dataKey="mediana_precio_m2_usd"
                        radius={[0, 6, 6, 0]}
                        barSize={22}
                        isAnimationActive={false}
                      >
                        {rankingData.map((entry) => (
                          <Cell
                            key={entry.barrio_localidad}
                            fill={entry.isSmallSample ? '#d97706' : '#1b4332'}
                            fillOpacity={entry.isSmallSample ? 0.85 : 1}
                          />
                        ))}
                        <LabelList
                          dataKey="mediana_precio_m2_usd"
                          position="right"
                          formatter={(val: number) => `US$ ${formatNumber(val, 1)}`}
                          style={{ fontSize: 11, fill: '#14211b', fontWeight: 600 }}
                        />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Embudo de Calidad ETL (5 etapas) */}
      <section
        aria-label="Embudo de Calidad ETL"
        className="rounded-xl border p-4 sm:p-5"
        style={{
          backgroundColor: 'var(--color-surface-card)',
          borderColor: 'var(--color-border)',
        }}
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold" style={{ color: 'var(--color-ink)' }}>
              Embudo de Calidad ETL (5 etapas)
            </h2>
            <p className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>
              Depuración desde extracción cruda de MercadoLibre hasta dataset deduplicado de lotes.
            </p>
          </div>
          <span
            className="rounded-full px-3 py-1 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--color-surface-muted)',
              color: 'var(--color-brand-primary)',
            }}
          >
            Retención final: 74,5% (894 / 1.200)
          </span>
        </div>

        <ol className="space-y-2.5">
          {ETL_FUNNEL_STAGES.map((stage, idx) => (
            <li key={stage.etapa} className="space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                <span className="font-semibold" style={{ color: 'var(--color-ink)' }}>
                  {stage.etapa}
                </span>
                <span className="font-mono font-bold" style={{ color: 'var(--color-ink)' }}>
                  {formatNumber(stage.count)}{' '}
                  <span className="font-normal" style={{ color: 'var(--color-ink-muted)' }}>
                    ({formatPercent(stage.pct, idx === 0 ? 0 : 1)})
                  </span>
                </span>
              </div>
              <div
                className="h-3 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: 'var(--color-surface-muted)' }}
              >
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${stage.pct}%`,
                    backgroundColor:
                      idx === ETL_FUNNEL_STAGES.length - 1
                        ? 'var(--color-brand-primary)'
                        : 'var(--color-brand-secondary)',
                    opacity: 1 - idx * 0.08,
                  }}
                />
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
