import { useId, useMemo } from 'react';
import { Search } from 'lucide-react';
import { FilterDrawer } from '../../components/FilterDrawer';
import type {
  FiltrosOportunidades,
  FlagRevision,
  OportunidadML,
  OportunidadSortKey,
} from '../../types/campar';

export interface OportunidadesFiltersProps {
  oportunidades: OportunidadML[];
  filtros: FiltrosOportunidades;
  sortBy: OportunidadSortKey;
  onChange: (next: FiltrosOportunidades) => void;
  onSortChange: (next: OportunidadSortKey) => void;
  onReset: () => void;
}

function isSet(value: string | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return trimmed !== '' && trimmed !== 'Todos' && trimmed !== 'Todas';
}

function countActiveFilters(filtros: FiltrosOportunidades): number {
  let count = 0;
  if (filtros.busqueda?.trim()) count++;
  if (isSet(filtros.valle_corredor)) count++;
  if (isSet(filtros.barrio_localidad)) count++;
  if (isSet(filtros.banda_superficie)) count++;
  if (filtros.flag_revision && filtros.flag_revision !== 'Todos') count++;
  if (typeof filtros.precio_max_usd === 'number' && Number.isFinite(filtros.precio_max_usd)) {
    count++;
  }
  if (filtros.tiene_escritura) count++;
  if (filtros.tiene_agua) count++;
  if (filtros.tiene_luz) count++;
  if (filtros.solo_doble_validacion) count++;
  return count;
}

/**
 * Collapsible mobile-first filter and sort controls for `Oportunidades_ML`.
 */
export function OportunidadesFilters({
  oportunidades,
  filtros,
  sortBy,
  onChange,
  onSortChange,
  onReset,
}: OportunidadesFiltersProps) {
  const baseId = useId();

  const valles = useMemo(() => {
    const set = new Set<string>();
    for (const op of oportunidades) {
      if (op.valle_corredor) set.add(op.valle_corredor);
    }
    return [...set].sort((a, b) => a.localeCompare(b, 'es'));
  }, [oportunidades]);

  const localidades = useMemo(() => {
    const selectedValle = isSet(filtros.valle_corredor) ? filtros.valle_corredor : null;
    const set = new Set<string>();
    for (const op of oportunidades) {
      if (selectedValle && op.valle_corredor !== selectedValle) continue;
      if (op.barrio_localidad) set.add(op.barrio_localidad);
    }
    return [...set].sort((a, b) => a.localeCompare(b, 'es'));
  }, [oportunidades, filtros.valle_corredor]);

  const bandas = useMemo(() => {
    const map = new Map<string, number>();
    for (const op of oportunidades) {
      if (!op.banda_superficie) continue;
      const existing = map.get(op.banda_superficie);
      if (existing === undefined || op.banda_orden < existing) {
        map.set(op.banda_superficie, op.banda_orden);
      }
    }
    return [...map.entries()]
      .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0], 'es'))
      .map(([name]) => name);
  }, [oportunidades]);

  const activeCount = countActiveFilters(filtros);

  const inputStyle = {
    backgroundColor: 'var(--color-surface)',
    borderColor: 'var(--color-border)',
    color: 'var(--color-ink)',
  };

  return (
    <FilterDrawer title="Filtros de Oportunidades" activeCount={activeCount} onReset={onReset}>
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-1">
            <label
              htmlFor={`${baseId}-search`}
              className="mb-1 block text-xs font-semibold"
              style={{ color: 'var(--color-ink-muted)' }}
            >
              Buscar
            </label>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                style={{ color: 'var(--color-ink-muted)' }}
              />
              <input
                id={`${baseId}-search`}
                type="search"
                value={filtros.busqueda ?? ''}
                onChange={(e) => onChange({ ...filtros, busqueda: e.target.value })}
                placeholder="Título, localidad o ID…"
                className="min-h-[44px] w-full rounded-lg border py-2 pl-9 pr-3 text-sm focus:outline-2"
                style={inputStyle}
              />
            </div>
          </div>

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
                  !oportunidades.some(
                    (op) =>
                      op.valle_corredor === nextValle &&
                      op.barrio_localidad === filtros.barrio_localidad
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

          <div>
            <label
              htmlFor={`${baseId}-flag`}
              className="mb-1 block text-xs font-semibold"
              style={{ color: 'var(--color-ink-muted)' }}
            >
              Estado de revisión
            </label>
            <select
              id={`${baseId}-flag`}
              value={filtros.flag_revision ?? 'Todos'}
              onChange={(e) =>
                onChange({
                  ...filtros,
                  flag_revision: e.target.value as FlagRevision | 'Todos',
                })
              }
              className="min-h-[44px] w-full rounded-lg border px-3 py-2 text-sm"
              style={inputStyle}
            >
              <option value="Todos">Todos</option>
              <option value="OK">OK</option>
              <option value="REVISAR">REVISAR</option>
            </select>
          </div>

          <div>
            <label
              htmlFor={`${baseId}-precio`}
              className="mb-1 block text-xs font-semibold"
              style={{ color: 'var(--color-ink-muted)' }}
            >
              Presupuesto máximo (USD)
            </label>
            <input
              id={`${baseId}-precio`}
              type="number"
              min={0}
              step={1000}
              value={
                typeof filtros.precio_max_usd === 'number' && Number.isFinite(filtros.precio_max_usd)
                  ? String(filtros.precio_max_usd)
                  : ''
              }
              onChange={(e) => {
                const raw = e.target.value.trim();
                const parsed = raw === '' ? null : Number(raw);
                onChange({
                  ...filtros,
                  precio_max_usd: parsed !== null && Number.isFinite(parsed) && parsed >= 0 ? parsed : null,
                });
              }}
              placeholder="Sin límite"
              className="min-h-[44px] w-full rounded-lg border px-3 py-2 text-sm"
              style={inputStyle}
            />
          </div>

          <div>
            <label
              htmlFor={`${baseId}-sort`}
              className="mb-1 block text-xs font-semibold"
              style={{ color: 'var(--color-ink-muted)' }}
            >
              Ordenar por
            </label>
            <select
              id={`${baseId}-sort`}
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as OportunidadSortKey)}
              className="min-h-[44px] w-full rounded-lg border px-3 py-2 text-sm font-medium"
              style={inputStyle}
            >
              <option value="gap_desc">Mayor Gap %</option>
              <option value="precio_asc">Menor Precio USD</option>
              <option value="precio_m2_asc">Menor USD/m²</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {[
            {
              key: 'tiene_escritura' as const,
              label: 'Con Escritura',
              checked: Boolean(filtros.tiene_escritura),
            },
            {
              key: 'tiene_agua' as const,
              label: 'Con Agua',
              checked: Boolean(filtros.tiene_agua),
            },
            {
              key: 'tiene_luz' as const,
              label: 'Con Luz',
              checked: Boolean(filtros.tiene_luz),
            },
            {
              key: 'solo_doble_validacion' as const,
              label: 'Solo Doble Validación',
              checked: Boolean(filtros.solo_doble_validacion),
            },
          ].map(({ key, label, checked }) => (
            <label
              key={key}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors select-none"
              style={
                checked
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
                checked={checked}
                onChange={(e) => onChange({ ...filtros, [key]: e.target.checked })}
                className="h-4 w-4 accent-[var(--color-brand-primary)]"
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </div>
    </FilterDrawer>
  );
}
