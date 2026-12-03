import { useEffect, useRef } from 'react';
import { FileText, MapPin, RotateCcw } from 'lucide-react';
import { DobleValidacionBadge, RevisionBadge, ServicePill } from '../../components/Badges';
import { SafeLink } from '../../components/SafeLink';
import type { OportunidadML } from '../../types/campar';
import { formatCurrencyUSD, formatNumber, formatPercent } from '../../utils/parse';
import { isDobleValidacion } from '../../utils/stats';

export interface OportunidadesListProps {
  oportunidades: OportunidadML[];
  totalCount: number;
  selectedId: string | null;
  onLocateOnMap: (id: string) => void;
  onOpenFicha: (id: string) => void;
  onResetFilters: () => void;
  oportunidadesSegmentoIds: ReadonlySet<string>;
}

/**
 * Mobile-friendly scannable card list for `Oportunidades_ML`,
 * synchronized bidirectionally with the Leaflet map's `selectedId`.
 */
export function OportunidadesList({
  oportunidades,
  totalCount,
  selectedId,
  onLocateOnMap,
  onOpenFicha,
  onResetFilters,
  oportunidadesSegmentoIds,
}: OportunidadesListProps) {
  const cardRefs = useRef<Map<string, HTMLElement>>(new Map());

  useEffect(() => {
    if (!selectedId) return;
    const el = cardRefs.current.get(selectedId);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [selectedId]);

  if (totalCount === 0) {
    return (
      <div
        className="rounded-xl border p-8 text-center"
        style={{
          backgroundColor: 'var(--color-surface-card)',
          borderColor: 'var(--color-border)',
        }}
      >
        <p className="font-display text-base font-bold" style={{ color: 'var(--color-ink)' }}>
          No hay oportunidades disponibles en Oportunidades_ML.
        </p>
        <p className="mt-1 text-sm" style={{ color: 'var(--color-ink-muted)' }}>
          Actualizá los datos desde Google Drive cuando existan nuevos lotes detectados.
        </p>
      </div>
    );
  }

  if (oportunidades.length === 0) {
    return (
      <div
        className="rounded-xl border p-8 text-center"
        style={{
          backgroundColor: 'var(--color-surface-card)',
          borderColor: 'var(--color-border)',
        }}
      >
        <p className="font-display text-base font-bold" style={{ color: 'var(--color-ink)' }}>
          No se encontraron oportunidades con los filtros actuales.
        </p>
        <p className="mt-1 text-sm" style={{ color: 'var(--color-ink-muted)' }}>
          Probá ampliando el presupuesto o limpiando algunos filtros.
        </p>
        <button
          type="button"
          onClick={onResetFilters}
          className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white"
          style={{ backgroundColor: 'var(--color-brand-primary)' }}
        >
          <RotateCcw aria-hidden="true" className="h-4 w-4" />
          <span>Limpiar filtros</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3" aria-label="Lista de oportunidades">
      {oportunidades.map((op) => {
        const isSelected = op.id_registro === selectedId;
        const doble = isDobleValidacion(op, oportunidadesSegmentoIds);
        const hasCoords =
          op.lat !== null &&
          op.lon !== null &&
          Number.isFinite(op.lat) &&
          Number.isFinite(op.lon);

        return (
          <article
            key={op.id_registro}
            ref={(el) => {
              if (el) {
                cardRefs.current.set(op.id_registro, el);
              } else {
                cardRefs.current.delete(op.id_registro);
              }
            }}
            data-selected={isSelected ? 'true' : 'false'}
            className="card-fluid rounded-xl border p-4 shadow-xs"
            style={{
              backgroundColor: 'var(--color-surface-card)',
              borderColor: isSelected ? 'var(--color-brand-primary)' : 'var(--color-border)',
              boxShadow: isSelected
                ? '0 0 0 2px color-mix(in srgb, var(--color-brand-primary) 22%, transparent)'
                : undefined,
            }}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p
                  className="text-xs font-semibold uppercase tracking-wide"
                  style={{ color: 'var(--color-ink-muted)' }}
                >
                  {op.barrio_localidad} · {op.valle_corredor}
                </p>
                <h3
                  className="mt-1 font-display text-base font-bold leading-snug"
                  style={{ color: 'var(--color-ink)' }}
                >
                  {op.titulo_publicacion || 'Lote en Sierras de Córdoba'}
                </h3>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                <RevisionBadge flag={op.flag_revision} />
                {doble ? <DobleValidacionBadge /> : null}
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div
                className="rounded-lg p-2.5"
                style={{ backgroundColor: 'var(--color-surface-muted)' }}
              >
                <span className="block text-[11px] font-medium" style={{ color: 'var(--color-ink-muted)' }}>
                  Precio USD
                </span>
                <span className="font-display text-sm font-bold" style={{ color: 'var(--color-ink)' }}>
                  {formatCurrencyUSD(op.precio_usd)}
                </span>
              </div>

              <div
                className="rounded-lg p-2.5"
                style={{ backgroundColor: 'var(--color-surface-muted)' }}
              >
                <span className="block text-[11px] font-medium" style={{ color: 'var(--color-ink-muted)' }}>
                  Superficie
                </span>
                <span className="font-display text-sm font-bold" style={{ color: 'var(--color-ink)' }}>
                  {formatNumber(op.superficie_m2)} m²
                </span>
              </div>

              <div
                className="rounded-lg p-2.5"
                style={{ backgroundColor: 'var(--color-surface-muted)' }}
              >
                <span className="block text-[11px] font-medium" style={{ color: 'var(--color-ink-muted)' }}>
                  USD/m² (Pub vs ML)
                </span>
                <span className="font-display text-sm font-bold" style={{ color: 'var(--color-ink)' }}>
                  {formatCurrencyUSD(op.precio_m2_usd, 1)} vs {formatCurrencyUSD(op.precio_modelo_m2, 1)}
                </span>
              </div>

              <div
                className="rounded-lg border p-2.5"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--color-audit-ok) 10%, var(--color-surface-card))',
                  borderColor: 'color-mix(in srgb, var(--color-audit-ok) 35%, var(--color-border))',
                }}
              >
                <span className="block text-[11px] font-semibold" style={{ color: 'var(--color-audit-ok)' }}>
                  Gap Arbitraje
                </span>
                <span
                  className="font-display text-base font-extrabold"
                  style={{ color: 'var(--color-audit-ok)' }}
                >
                  {op.gap_arbitraje_pct > 0 ? '+' : ''}
                  {formatPercent(op.gap_arbitraje_pct, 1)}
                </span>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                <ServicePill service="agua" available={op.tiene_agua} />
                <ServicePill service="luz" available={op.tiene_luz} />
                <ServicePill service="escritura" available={op.tiene_escritura} />
              </div>
              <span className="text-xs font-medium" style={{ color: 'var(--color-ink-muted)' }}>
                ID: {op.id_registro}
              </span>
            </div>

            <div
              className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3"
              style={{ borderColor: 'var(--color-border)' }}
            >
              <SafeLink
                href={op.url_publicacion}
                ariaLabel={`Abrir publicación de ${op.titulo_publicacion || op.id_registro}`}
                fallbackText="Sin publicación"
                className="border border-[var(--color-brand-primary)] bg-[var(--color-brand-primary)] !text-white hover:opacity-90"
              >
                Abrir publicación
              </SafeLink>

              <SafeLink
                href={op.url_google_maps}
                ariaLabel={`Maps (${op.barrio_localidad})`}
                fallbackText="Sin Maps"
                className="border border-[var(--color-border)] bg-[var(--color-surface)]"
              >
                Maps
              </SafeLink>

              <button
                type="button"
                onClick={() => onOpenFicha(op.id_registro)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors hover:opacity-85"
                style={{
                  backgroundColor: 'var(--color-surface-muted)',
                  borderColor: 'var(--color-border)',
                  color: 'var(--color-ink)',
                }}
              >
                <FileText aria-hidden="true" className="h-4 w-4" />
                <span>Ver ficha</span>
              </button>

              <button
                type="button"
                disabled={!hasCoords}
                onClick={() => onLocateOnMap(op.id_registro)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--color-surface)',
                  borderColor: 'var(--color-border)',
                  color: 'var(--color-brand-primary)',
                }}
              >
                <MapPin aria-hidden="true" className="h-4 w-4" />
                <span>Ubicar en mapa</span>
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
