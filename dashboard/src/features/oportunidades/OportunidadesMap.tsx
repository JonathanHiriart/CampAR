import { memo, useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet';
import { FileText, MapPin } from 'lucide-react';
import { DobleValidacionBadge, RevisionBadge, ServicePill } from '../../components/Badges';
import { SafeLink } from '../../components/SafeLink';
import type { OportunidadML } from '../../types/campar';
import { formatCurrencyUSD, formatNumber, formatPercent } from '../../utils/parse';
import { isDobleValidacion } from '../../utils/stats';

const DEFAULT_CENTER: [number, number] = [-31.45, -64.5];
const DEFAULT_ZOOM = 9;

export interface OportunidadesMapProps {
  oportunidades: OportunidadML[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onOpenFicha: (id: string) => void;
  oportunidadesSegmentoIds: ReadonlySet<string>;
  isVisible?: boolean;
}

interface MappableOportunidad extends OportunidadML {
  lat: number;
  lon: number;
}

function hasValidCoords(op: OportunidadML): op is MappableOportunidad {
  return (
    op.lat !== null &&
    op.lon !== null &&
    Number.isFinite(op.lat) &&
    Number.isFinite(op.lon)
  );
}

interface MapControllerProps {
  mappableOps: MappableOportunidad[];
  selectedId: string | null;
  markerRefs: React.MutableRefObject<Map<string, L.CircleMarker>>;
  isVisible: boolean;
}

function MapController({ mappableOps, selectedId, markerRefs, isVisible }: MapControllerProps) {
  const map = useMap();
  const boundsKey = useMemo(
    () => mappableOps.map((op) => `${op.id_registro}:${op.lat}:${op.lon}`).join('|'),
    [mappableOps]
  );

  useEffect(() => {
    if (isVisible) {
      map.invalidateSize();
    }
  }, [isVisible, map]);

  useEffect(() => {
    if (mappableOps.length === 0) {
      map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
      return;
    }

    if (mappableOps.length === 1) {
      map.setView([mappableOps[0].lat, mappableOps[0].lon], 13);
      return;
    }

    const bounds = L.latLngBounds(mappableOps.map((op) => [op.lat, op.lon] as [number, number]));
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 13 });
    }
  }, [boundsKey, mappableOps, map]);

  useEffect(() => {
    if (!selectedId) return;
    const selected = mappableOps.find((op) => op.id_registro === selectedId);
    if (!selected) return;

    const currentZoom = typeof map.getZoom === 'function' ? map.getZoom() : DEFAULT_ZOOM;
    map.setView([selected.lat, selected.lon], Math.max(currentZoom, 12));

    const marker = markerRefs.current.get(selectedId);
    if (marker) {
      if (typeof marker.bringToFront === 'function') {
        marker.bringToFront();
      }
      if (typeof marker.openPopup === 'function') {
        marker.openPopup();
      }
    }
  }, [selectedId, mappableOps, markerRefs, map, isVisible]);

  return null;
}

/**
 * Interactive Leaflet map of `Oportunidades_ML` centered on Sierras de Córdoba,
 * synchronized with list selection and exposing direct links to MercadoLibre, Google Maps, and Ficha.
 */
export const OportunidadesMap = memo(function OportunidadesMap({
  oportunidades,
  selectedId,
  onSelect,
  onOpenFicha,
  oportunidadesSegmentoIds,
  isVisible = true,
}: OportunidadesMapProps) {
  const markerRefs = useRef<Map<string, L.CircleMarker>>(new Map());
  const mappableOps = useMemo(() => oportunidades.filter(hasValidCoords), [oportunidades]);
  const missingCoordsCount = oportunidades.length - mappableOps.length;

  return (
    <section
      aria-label="Mapa de oportunidades"
      className="overflow-hidden rounded-xl border shadow-xs"
      style={{
        backgroundColor: 'var(--color-surface-card)',
        borderColor: 'var(--color-border)',
      }}
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 text-xs"
        style={{
          backgroundColor: 'var(--color-surface-muted)',
          borderColor: 'var(--color-border)',
          color: 'var(--color-ink)',
        }}
      >
        <div className="flex items-center gap-2 font-semibold">
          <MapPin
            aria-hidden="true"
            className="h-4 w-4"
            style={{ color: 'var(--color-brand-primary)' }}
          />
          <span>
            {formatNumber(mappableOps.length)} en mapa
            {missingCoordsCount > 0 ? ` · ${formatNumber(missingCoordsCount)} sin coordenadas` : ''}
          </span>
        </div>
        <div className="flex items-center gap-3 font-medium">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: '#1b4332' }}
            />
            OK
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: '#d97706' }}
            />
            REVISAR
          </span>
        </div>
      </div>

      <div className="relative h-[420px] w-full sm:h-[480px] lg:h-[calc(100vh-14rem)] lg:min-h-[500px]">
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

          <MapController
            mappableOps={mappableOps}
            selectedId={selectedId}
            markerRefs={markerRefs}
            isVisible={isVisible}
          />

          {mappableOps.map((op) => {
            const isSelected = op.id_registro === selectedId;
            const isOk = op.flag_revision === 'OK';
            const fillColor = isOk ? '#15803d' : '#d97706';
            const strokeColor = isSelected ? '#14211b' : isOk ? '#1b4332' : '#b45309';
            const doble = isDobleValidacion(op, oportunidadesSegmentoIds);

            return (
              <CircleMarker
                key={op.id_registro}
                center={[op.lat, op.lon]}
                radius={isSelected ? 11 : 7}
                pathOptions={{
                  color: strokeColor,
                  fillColor,
                  fillOpacity: isSelected ? 0.95 : 0.78,
                  weight: isSelected ? 3 : 1.75,
                }}
                ref={(layer) => {
                  if (layer) {
                    markerRefs.current.set(op.id_registro, layer);
                  } else {
                    markerRefs.current.delete(op.id_registro);
                  }
                }}
                eventHandlers={{
                  click: () => onSelect(op.id_registro),
                }}
              >
                <Popup maxWidth={320} minWidth={250}>
                  <div className="space-y-2.5 py-0.5 text-left" style={{ color: 'var(--color-ink)' }}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <RevisionBadge flag={op.flag_revision} />
                      {doble ? <DobleValidacionBadge /> : null}
                    </div>

                    <div>
                      <p className="text-xs font-semibold" style={{ color: 'var(--color-ink-muted)' }}>
                        {op.barrio_localidad} · {op.valle_corredor}
                      </p>
                      <h3 className="mt-0.5 text-sm font-bold leading-snug">
                        {op.titulo_publicacion || 'Lote en Sierras de Córdoba'}
                      </h3>
                    </div>

                    <div
                      className="grid grid-cols-2 gap-2 rounded-lg p-2 text-xs"
                      style={{ backgroundColor: 'var(--color-surface-muted)' }}
                    >
                      <div>
                        <span className="block text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
                          Precio USD
                        </span>
                        <strong className="font-bold">{formatCurrencyUSD(op.precio_usd)}</strong>
                      </div>
                      <div>
                        <span className="block text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
                          Superficie
                        </span>
                        <strong className="font-bold">{formatNumber(op.superficie_m2)} m²</strong>
                      </div>
                      <div>
                        <span className="block text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
                          Pub vs Modelo ML
                        </span>
                        <strong className="font-bold">
                          {formatCurrencyUSD(op.precio_m2_usd, 1)} vs{' '}
                          {formatCurrencyUSD(op.precio_modelo_m2, 1)}/m²
                        </strong>
                      </div>
                      <div>
                        <span className="block text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
                          Gap Arbitraje
                        </span>
                        <strong
                          className="font-bold"
                          style={{ color: 'var(--color-audit-ok)' }}
                        >
                          {op.gap_arbitraje_pct > 0 ? '+' : ''}
                          {formatPercent(op.gap_arbitraje_pct, 1)}
                        </strong>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1">
                      <ServicePill service="agua" available={op.tiene_agua} />
                      <ServicePill service="luz" available={op.tiene_luz} />
                      <ServicePill service="escritura" available={op.tiene_escritura} />
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <SafeLink
                        href={op.url_publicacion}
                        ariaLabel={`Ver publicación de ${op.titulo_publicacion || op.id_registro}`}
                        fallbackText="Sin publicación"
                        className="!px-2.5 !py-1.5 !text-xs border border-[var(--color-brand-primary)] bg-[var(--color-brand-primary)] !text-white hover:opacity-90"
                      >
                        Ver publicación
                      </SafeLink>
                      <SafeLink
                        href={op.url_google_maps}
                        ariaLabel={`Ver en Maps (${op.barrio_localidad})`}
                        fallbackText="Sin Maps"
                        className="!px-2.5 !py-1.5 !text-xs border border-[var(--color-border)] bg-[var(--color-surface)]"
                      >
                        Ver en Maps
                      </SafeLink>
                      <button
                        type="button"
                        onClick={() => onOpenFicha(op.id_registro)}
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
              </CircleMarker>
            );
          })}
        </MapContainer>
      </div>
    </section>
  );
});
