import { useId, useMemo } from 'react';
import { FilterDrawer } from '../../components/FilterDrawer';
import type { FiltrosLotes, Lote, RiesgoAmbiental } from '../../types/campar';
import { formatCurrencyUSD, formatNumber } from '../../utils/parse';

export interface GlobalFiltersBarProps {
  lotes: Lote[];
  filteredCount: number;
  filtros: FiltrosLotes;
  onChange: (next: FiltrosLotes) => void;
  onReset: () => void;
}

const RIESGO_ORDEN: RiesgoAmbiental[] = ['BAJO', 'MEDIO', 'ALTO'];

function isSet(value: string | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return trimmed !== '' && trimmed !== 'Todos' && trimmed !== 'Todas';
}

function isLoteRecord(item: Lote): boolean {
  if ('tipo_tabla' in item) {
    return (item as Lote & { tipo_tabla?: string }).tipo_tabla === 'lote';
  }
  return true;
}

function countActiveFilters(filtros: FiltrosLotes): number {
  let count = 0;
  if (isSet(filtros.valle_corredor)) count++;
  if (isSet(filtros.barrio_localidad)) count++;
  if (filtros.riesgo_ambiental && filtros.riesgo_ambiental !== 'Todos') count++;
  if (isSet(filtros.banda_superficie)) count++;
  if (typeof filtros.precio_max_usd === 'number' && Number.isFinite(filtros.precio_max_usd)) {
    count++;
  }
  if (filtros.solo_oportunidades_segmento) count++;
  return count;
}

/**
 * Shared global filter bar for Sección 2 (`Datos EDA`), operating strictly on `tipo_tabla === 'lote'` records
 * and collapsing cleanly into a mobile drawer.
 */
export function GlobalFiltersBar({
  lotes,
  filteredCount,
  filtros,
  onChange,
  onReset,
}: GlobalFiltersBarProps) {
  const baseId = useId();
  const validLotes = useMemo(() => lotes.filter(isLoteRecord), [lotes]);

  const valles = useMemo(() => {
    const set = new Set<string>();
    for (const lote of validLotes) {
      if (lote.valle_corredor) set.add(lote.valle_corredor);
    }
    return [...set].sort((a, b) => a.localeCompare(b, 'es'));
  }, [validLotes]);

  const localidades = useMemo(() => {
    const selectedValle = isSet(filtros.valle_corredor) ? filtros.valle_corredor : null;
    const set = new Set<string>();
    for (const lote of validLotes) {
      if (selectedValle && lote.valle_corredor !== selectedValle) continue;
      if (lote.barrio_localidad) set.add(lote.barrio_localidad);
    }
    return [...set].sort((a, b) => a.localeCompare(b, 'es'));
  }, [validLotes, filtros.valle_corredor]);

  const bandas = useMemo(() => {
    const map = new Map<string, number>();
    for (const lote of validLotes) {
      if (!lote.banda_superficie) continue;
      const existing = map.get(lote.banda_superficie);
      if (existing === undefined || lote.banda_orden < existing) {
        map.set(lote.banda_superficie, lote.banda_orden);
      }
    }
    return [...map.entries()]
      .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0], 'es'))
      .map(([name]) => name);
  }, [validLotes]);

  const { minPrice, maxPrice } = useMemo(() => {
    if (validLotes.length === 0) {
      return { minPrice: 0, maxPrice: 100000 };
    }
    let min = Infinity;
    let max = 0;
    for (const lote of validLotes) {
      if (Number.isFinite(lote.precio_usd)) {
        if (lote.precio_usd < min) min = lote.precio_usd;
        if (lote.precio_usd > max) max = lote.precio_usd;
      }
    }
    const safeMin = Number.isFinite(min) ? Math.max(0, Math.floor(min / 1000) * 1000) : 0;
    const safeMax = max > safeMin ? Math.ceil(max / 1000) * 1000 : safeMin + 1000;
    return { minPrice: safeMin, maxPrice: safeMax };
  }, [validLotes]);

  const sliderValue =
    typeof filtros.precio_max_usd === 'number' && Number.isFinite(filtros.precio_max_usd)
      ? Math.min(Math.max(filtros.precio_max_usd, minPrice), maxPrice)
      : maxPrice;

  const activeCount = countActiveFilters(filtros);

  const inputStyle = {
    backgroundColor: 'var(--color-surface)',
    borderColor: 'var(--color-border)',
    color: 'var(--color-ink)',
  };

  return (
    <FilterDrawer
      title={`Filtros Globales (${formatNumber(filteredCount)} de ${formatNumber(validLotes.length)} lotes)`}
      activeCount={activeCount}
      onReset={onReset}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor={`${baseId}-valle`}
              className="mb-1 block text-xs font-semibold"
              style={{ color: 'var(--color-ink-muted)' }}
            >
              Valle / Corredor
            </label>
            <select
              id={`${baseId}-valle`}
              value={filtros.valle_corredor ?? 'Todos'}
              onChange={(e) => {
                const nextValle = e.target.value;
                const resetLoc =
                  nextValle !== 'Todos' &&
                  isSet(filtros.barrio_localidad) &&
                  !validLotes.some(
                    (l) =>
                      l.valle_corredor === nextValle &&
                      l.barrio_localidad === filtros.barrio_localidad
                  );
                onChange({
                  ...filtros,
                  valle_corredor: nextValle,
                  barrio_localidad: resetLoc ? 'Todas' : filtros.barrio_localidad,
                });
              }}
              className="min-h-[44px] w-full rounded-lg border px-3 py-2 text-sm"
              style={inputStyle}
            >
              <option value="Todos">Todos</option>
              {valles.map((valle) => (
                <option key={valle} value={valle}>
                  {valle}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor={`${baseId}-localidad`}
              className="mb-1 block text-xs font-semibold"
              style={{ color: 'var(--color-ink-muted)' }}
            >
              Localidad
            </label>
            <select
              id={`${baseId}-localidad`}
              value={filtros.barrio_localidad ?? 'Todas'}
              onChange={(e) => onChange({ ...filtros, barrio_localidad: e.target.value })}
              className="min-h-[44px] w-full rounded-lg border px-3 py-2 text-sm"
              style={inputStyle}
            >
              <option value="Todas">Todas</option>
              {localidades.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor={`${baseId}-riesgo`}
              className="mb-1 block text-xs font-semibold"
              style={{ color: 'var(--color-ink-muted)' }}
            >
              Riesgo ambiental
            </label>
            <select
              id={`${baseId}-riesgo`}
              value={filtros.riesgo_ambiental ?? 'Todos'}
              onChange={(e) =>
                onChange({
                  ...filtros,
                  riesgo_ambiental: e.target.value as RiesgoAmbiental | 'Todos',
                })
              }
              className="min-h-[44px] w-full rounded-lg border px-3 py-2 text-sm"
              style={inputStyle}
            >
              <option value="Todos">Todos</option>
              {RIESGO_ORDEN.map((riesgo) => (
                <option key={riesgo} value={riesgo}>
                  {riesgo}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor={`${baseId}-banda`}
              className="mb-1 block text-xs font-semibold"
              style={{ color: 'var(--color-ink-muted)' }}
            >
              Banda de superficie
            </label>
            <select
              id={`${baseId}-banda`}
              value={filtros.banda_superficie ?? 'Todas'}
              onChange={(e) => onChange({ ...filtros, banda_superficie: e.target.value })}
              className="min-h-[44px] w-full rounded-lg border px-3 py-2 text-sm"
              style={inputStyle}
            >
              <option value="Todas">Todas</option>
              {bandas.map((banda) => (
                <option key={banda} value={banda}>
                  {banda}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex-1 sm:max-w-md">
            <div className="mb-1 flex items-center justify-between gap-2">
              <label
                htmlFor={`${baseId}-precio-slider`}
                className="text-xs font-semibold"
                style={{ color: 'var(--color-ink-muted)' }}
              >
                Presupuesto máximo (USD)
              </label>
              <span className="text-xs font-bold" style={{ color: 'var(--color-ink)' }}>
                {typeof filtros.precio_max_usd === 'number' &&
                Number.isFinite(filtros.precio_max_usd)
                  ? `Hasta ${formatCurrencyUSD(filtros.precio_max_usd)}`
                  : 'Sin límite'}
              </span>
            </div>
            <div className="flex min-h-[44px] items-center gap-3">
              <input
                id={`${baseId}-precio-slider`}
                type="range"
                min={minPrice}
                max={maxPrice}
                step={1000}
                value={sliderValue}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onChange({
                    ...filtros,
                    precio_max_usd: val >= maxPrice ? null : val,
                  });
                }}
                className="h-2 w-full cursor-pointer accent-[var(--color-brand-primary)]"
              />
            </div>
          </div>

          <label
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 self-start rounded-lg border px-3 py-2 text-xs font-semibold transition-colors select-none sm:self-end"
            style={
              filtros.solo_oportunidades_segmento
                ? {
                    backgroundColor: 'var(--color-surface-muted)',
                    borderColor: 'var(--color-brand-primary)',
                    color: 'var(--color-brand-primary)',
                  }
                : {
                    backgroundColor: 'var(--color-surface)',
                    borderColor: 'var(--color-border)',
                    color: 'var(--color-ink)',
                  }
            }
          >
            <input
              type="checkbox"
              checked={Boolean(filtros.solo_oportunidades_segmento)}
              onChange={(e) =>
                onChange({ ...filtros, solo_oportunidades_segmento: e.target.checked })
              }
              className="h-4 w-4 accent-[var(--color-brand-primary)]"
            />
            <span>Solo oportunidades del segmento</span>
          </label>
        </div>
      </div>
    </FilterDrawer>
  );
}
