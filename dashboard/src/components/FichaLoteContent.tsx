import { useEffect } from 'react';
import { CircleMarker, MapContainer, TileLayer, useMap } from 'react-leaflet';
import {
  CheckCircle2,
  Compass,
  Droplets,
  FileCheck2,
  MapPin,
  Mountain,
  Star,
  Trees,
  Waves,
  XCircle,
  Zap,
} from 'lucide-react';
import type { Lote, OportunidadML, RiesgoAmbiental } from '../types/campar';
import { formatCurrencyUSD, formatNumber, formatPercent } from '../utils/parse';
import { DobleValidacionBadge, RevisionBadge, RiesgoBadge } from './Badges';
import { SafeLink } from './SafeLink';

export interface FichaLoteContentProps {
  lote: Lote;
  oportunidad?: OportunidadML;
  isDobleValidacion?: boolean;
}

const RISK_COLORS: Record<RiesgoAmbiental, { stroke: string; fill: string }> = {
  BAJO: { stroke: '#15803d', fill: '#16a34a' },
  MEDIO: { stroke: '#b45309', fill: '#eab308' },
  ALTO: { stroke: '#b91c1c', fill: '#dc2626' },
};

function MiniMapController({ lat, lon }: { lat: number; lon: number }) {
  const map = useMap();

  useEffect(() => {
    map.setView([lat, lon], 14);
    if (typeof map.invalidateSize === 'function') {
      map.invalidateSize();
    }
  }, [lat, lon, map]);

  return null;
}

function hasValidCoordinates(lote: Lote): lote is Lote & { lat: number; lon: number } {
  return (
    lote.lat !== null &&
    lote.lon !== null &&
    Number.isFinite(lote.lat) &&
    Number.isFinite(lote.lon)
  );
}

/**
 * Shared detailed lot inspector view rendered inside both `FichaLoteModal` and `FichaView`.
 */
export function FichaLoteContent({
  lote,
  oportunidad,
  isDobleValidacion = false,
}: FichaLoteContentProps) {
  const precioPubM2 = lote.precio_m2_usd;
  const precioSegM2 = lote.precio_referencia_segmento_m2;
  const precioMlM2 = oportunidad ? oportunidad.precio_modelo_m2 : null;

  const maxComparisonM2 = Math.max(
    precioPubM2 || 0,
    precioSegM2 ?? 0,
    precioMlM2 ?? 0,
    1
  );

  const checklist = [
    { key: 'agua', label: 'Agua', available: lote.tiene_agua, Icon: Droplets },
    { key: 'luz', label: 'Luz', available: lote.tiene_luz, Icon: Zap },
    { key: 'escritura', label: 'Escritura', available: lote.tiene_escritura, Icon: FileCheck2 },
    { key: 'arboleda', label: 'Arboleda', available: lote.tiene_arboleda, Icon: Trees },
    { key: 'rio', label: 'Río', available: lote.tiene_rio, Icon: Waves },
  ];

  const bioMetrics = [
    {
      label: 'Pendiente media',
      value:
        lote.pendiente_media_grados !== null
          ? `${formatNumber(lote.pendiente_media_grados, 1)}°`
          : '—',
      Icon: Mountain,
    },
    {
      label: 'NDVI sombra verano',
      value: formatNumber(lote.ndvi_sombra_verano, 2),
      Icon: Trees,
    },
    {
      label: 'Distancia camping mín.',
      value:
        lote.distancia_camping_min_km !== null
          ? `${formatNumber(lote.distancia_camping_min_km, 1)} km`
          : '—',
      Icon: Compass,
    },
    {
      label: 'NPS proxy zona',
      value: formatNumber(lote.nps_proxy_zona, 1),
      Icon: Star,
    },
  ];

  const riskColor = RISK_COLORS[lote.riesgo_ambiental] ?? RISK_COLORS.MEDIO;
  const mappable = hasValidCoordinates(lote);

  return (
    <div className="space-y-5">
      {/* Encabezado e identificadores */}
      <header className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="rounded-md border px-2 py-0.5 font-mono text-xs font-semibold"
            style={{
              backgroundColor: 'var(--color-surface-muted)',
              borderColor: 'var(--color-border)',
              color: 'var(--color-ink)',
            }}
          >
            ID: {lote.id_registro}
          </span>
          <RiesgoBadge riesgo={lote.riesgo_ambiental} />
          {oportunidad ? <RevisionBadge flag={oportunidad.flag_revision} /> : null}
          {isDobleValidacion ? <DobleValidacionBadge /> : null}
          {lote.es_oportunidad_segmento ? (
            <span
              className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--color-brand-secondary) 12%, var(--color-surface-card))',
                borderColor: 'var(--color-brand-secondary)',
                color: 'var(--color-brand-primary)',
              }}
            >
              Oportunidad Segmento
            </span>
          ) : null}
        </div>

        <div>
          <h3
            className="font-display text-lg font-bold leading-snug sm:text-xl"
            style={{ color: 'var(--color-ink)' }}
          >
            {lote.titulo_publicacion || 'Lote en Sierras de Córdoba'}
          </h3>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm" style={{ color: 'var(--color-ink-muted)' }}>
            <span className="inline-flex items-center gap-1 font-medium" style={{ color: 'var(--color-ink)' }}>
              <MapPin aria-hidden="true" className="h-4 w-4" style={{ color: 'var(--color-brand-primary)' }} />
              {lote.barrio_localidad || 'Sin localidad'}
            </span>
            <span>·</span>
            <span>{lote.valle_corredor || 'Sin valle'}</span>
            <span>·</span>
            <span>
              {formatNumber(lote.superficie_m2)} m² ({lote.banda_superficie || 'Sin banda'})
            </span>
          </p>
        </div>
      </header>

      {/* Bloque comparativo de valuación */}
      <section
        aria-label="Comparativa de valuación"
        className="rounded-xl border p-4"
        style={{
          backgroundColor: 'var(--color-surface)',
          borderColor: 'var(--color-border)',
        }}
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-display text-sm font-bold uppercase tracking-wide" style={{ color: 'var(--color-ink)' }}>
            Comparativa de Valuación
          </h4>
          {lote.fecha_extraccion ? (
            <span className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>
              Corte: {lote.fecha_extraccion}
            </span>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {/* Precio publicado */}
          <div
            className="rounded-lg border p-3"
            style={{
              backgroundColor: 'var(--color-surface-card)',
              borderColor: 'var(--color-border)',
            }}
          >
            <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--color-ink-muted)' }}>
              Precio publicado
            </p>
            <p className="mt-1 font-display text-xl font-bold" style={{ color: 'var(--color-ink)' }}>
              {formatCurrencyUSD(precioPubM2, 1)}/m²
            </p>
            <p className="mt-1 text-xs" style={{ color: 'var(--color-ink-muted)' }}>
              Total: <strong style={{ color: 'var(--color-ink)' }}>{formatCurrencyUSD(lote.precio_usd)}</strong>
            </p>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--color-surface-muted)' }}>
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.min(100, Math.round((precioPubM2 / maxComparisonM2) * 100))}%`,
                  backgroundColor: 'var(--color-ink)',
                }}
              />
            </div>
          </div>

          {/* Mediana del segmento */}
          <div
            className="rounded-lg border p-3"
            style={{
              backgroundColor: 'var(--color-surface-card)',
              borderColor: 'var(--color-border)',
            }}
          >
            <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--color-ink-muted)' }}>
              Mediana del segmento
            </p>
            <p className="mt-1 font-display text-xl font-bold" style={{ color: 'var(--color-brand-primary)' }}>
              {precioSegM2 !== null ? `${formatCurrencyUSD(precioSegM2, 1)}/m²` : '—'}
            </p>
            <p className="mt-1 text-xs" style={{ color: 'var(--color-ink-muted)' }}>
              {lote.descuento_vs_segmento_pct !== null
                ? `Descuento seg.: ${formatPercent(lote.descuento_vs_segmento_pct, 1)}`
                : 'Sin referencia de segmento'}
              {lote.segmento_n > 0 ? ` · n=${formatNumber(lote.segmento_n)}` : ''}
            </p>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--color-surface-muted)' }}>
              <div
                className="h-full rounded-full"
                style={{
                  width: `${precioSegM2 !== null ? Math.min(100, Math.round((precioSegM2 / maxComparisonM2) * 100)) : 0}%`,
                  backgroundColor: 'var(--color-brand-secondary)',
                }}
              />
            </div>
          </div>

          {/* Valor justo ML */}
          <div
            className="rounded-lg border p-3"
            style={{
              backgroundColor: 'var(--color-surface-card)',
              borderColor: oportunidad ? 'var(--color-brand-primary)' : 'var(--color-border)',
            }}
          >
            <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--color-ink-muted)' }}>
              Valor justo ML
            </p>
            {oportunidad ? (
              <>
                <p className="mt-1 font-display text-xl font-bold" style={{ color: 'var(--color-audit-ok)' }}>
                  {formatCurrencyUSD(oportunidad.precio_modelo_m2, 1)}/m²
                </p>
                <p className="mt-1 text-xs" style={{ color: 'var(--color-ink-muted)' }}>
                  Gap:{' '}
                  <strong
                    style={{
                      color:
                        oportunidad.gap_arbitraje_pct >= 0
                          ? 'var(--color-audit-ok)'
                          : 'var(--color-risk-high)',
                    }}
                  >
                    {oportunidad.gap_arbitraje_pct > 0 ? '+' : ''}
                    {formatPercent(oportunidad.gap_arbitraje_pct, 1)}
                  </strong>
                  {' · '}
                  Est. {formatCurrencyUSD(oportunidad.precio_modelo_total_usd)}
                </p>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--color-surface-muted)' }}>
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.min(100, Math.round((oportunidad.precio_modelo_m2 / maxComparisonM2) * 100))}%`,
                      backgroundColor: 'var(--color-audit-ok)',
                    }}
                  />
                </div>
              </>
            ) : (
              <>
                <p className="mt-1 font-display text-base font-semibold" style={{ color: 'var(--color-ink-muted)' }}>
                  No incluido en Oportunidades_ML
                </p>
                <p className="mt-1 text-xs" style={{ color: 'var(--color-ink-muted)' }}>
                  Evaluación disponible solo por segmento de Datos EDA.
                </p>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Checklist de infraestructura y métricas biofísicas */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section
          aria-label="Checklist de infraestructura"
          className="rounded-xl border p-4"
          style={{
            backgroundColor: 'var(--color-surface-card)',
            borderColor: 'var(--color-border)',
          }}
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h4 className="font-display text-sm font-bold uppercase tracking-wide" style={{ color: 'var(--color-ink)' }}>
              Infraestructura y Servicios
            </h4>
            <span
              className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--color-surface-muted)',
                color: 'var(--color-brand-primary)',
              }}
            >
              Score: {formatNumber(lote.score_servicios)}
            </span>
          </div>

          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {checklist.map(({ key, label, available, Icon }) => (
              <li
                key={key}
                className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm"
                style={
                  available
                    ? {
                        backgroundColor: 'var(--color-surface-muted)',
                        borderColor: 'var(--color-brand-secondary)',
                        color: 'var(--color-ink)',
                      }
                    : {
                        backgroundColor: 'var(--color-surface)',
                        borderColor: 'var(--color-border)',
                        color: 'var(--color-ink-muted)',
                      }
                }
              >
                <span className="inline-flex items-center gap-2 font-medium">
                  <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold">
                  {available ? (
                    <>
                      <CheckCircle2
                        aria-hidden="true"
                        className="h-4 w-4"
                        style={{ color: 'var(--color-audit-ok)' }}
                      />
                      <span>Sí</span>
                    </>
                  ) : (
                    <>
                      <XCircle
                        aria-hidden="true"
                        className="h-4 w-4"
                        style={{ color: 'var(--color-ink-muted)' }}
                      />
                      <span>No</span>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section
          aria-label="Métricas biofísicas y entorno"
          className="rounded-xl border p-4"
          style={{
            backgroundColor: 'var(--color-surface-card)',
            borderColor: 'var(--color-border)',
          }}
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h4 className="font-display text-sm font-bold uppercase tracking-wide" style={{ color: 'var(--color-ink)' }}>
              Métricas Biofísicas y Entorno
            </h4>
            <span className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>
              {formatNumber(lote.campings_5km)} campings ≤5 km
            </span>
          </div>

          <dl className="grid grid-cols-2 gap-2.5">
            {bioMetrics.map(({ label, value, Icon }) => (
              <div
                key={label}
                className="rounded-lg border p-2.5"
                style={{
                  backgroundColor: 'var(--color-surface)',
                  borderColor: 'var(--color-border)',
                }}
              >
                <dt className="flex items-center gap-1.5 text-xs font-medium" style={{ color: 'var(--color-ink-muted)' }}>
                  <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                  <span>{label}</span>
                </dt>
                <dd className="mt-1 font-display text-base font-bold" style={{ color: 'var(--color-ink)' }}>
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      {/* Mini mapa y acciones externas seguras */}
      <section
        aria-label="Ubicación y enlaces externos"
        className="overflow-hidden rounded-xl border"
        style={{
          backgroundColor: 'var(--color-surface-card)',
          borderColor: 'var(--color-border)',
        }}
      >
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5"
          style={{
            backgroundColor: 'var(--color-surface-muted)',
            borderColor: 'var(--color-border)',
          }}
        >
          <span className="text-xs font-semibold" style={{ color: 'var(--color-ink)' }}>
            Ubicación geográfica
          </span>
          {mappable ? (
            <span className="font-mono text-xs" style={{ color: 'var(--color-ink-muted)' }}>
              {lote.lat.toFixed(5)}, {lote.lon.toFixed(5)}
            </span>
          ) : null}
        </div>

        {mappable ? (
          <div className="h-52 w-full sm:h-60">
            <MapContainer
              center={[lote.lat, lote.lon]}
              zoom={14}
              scrollWheelZoom={false}
              preferCanvas={true}
              className="h-full w-full"
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <MiniMapController lat={lote.lat} lon={lote.lon} />
              <CircleMarker
                center={[lote.lat, lote.lon]}
                radius={10}
                pathOptions={{
                  color: riskColor.stroke,
                  fillColor: riskColor.fill,
                  fillOpacity: 0.75,
                  weight: 2.5,
                }}
              />
            </MapContainer>
          </div>
        ) : (
          <div className="px-4 py-6 text-center text-sm" style={{ color: 'var(--color-ink-muted)' }}>
            Sin coordenadas geográficas disponibles para mostrar el mini mapa.
          </div>
        )}

        <div
          className="flex flex-wrap items-center gap-2.5 border-t px-4 py-3"
          style={{ borderColor: 'var(--color-border)' }}
        >
          <SafeLink
            href={lote.url_publicacion}
            ariaLabel={`Ver publicación de ${lote.titulo_publicacion || lote.id_registro}`}
            fallbackText="Publicación no disponible"
            className="border border-[var(--color-brand-primary)] bg-[var(--color-brand-primary)] !text-white hover:opacity-90"
          >
            Ver publicación
          </SafeLink>
          <SafeLink
            href={lote.url_google_maps}
            ariaLabel={`Ver en Google Maps (${lote.barrio_localidad || lote.id_registro})`}
            fallbackText="Google Maps no disponible"
            className="border border-[var(--color-border)] bg-[var(--color-surface)]"
          >
            Ver en Google Maps
          </SafeLink>
        </div>
      </section>
    </div>
  );
}
