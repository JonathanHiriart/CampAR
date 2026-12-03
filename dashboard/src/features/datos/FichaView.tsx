import { useId, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { FichaLoteContent } from '../../components/FichaLoteContent';
import { useData } from '../../context/DataContext';
import type { Lote } from '../../types/campar';
import { formatCurrencyUSD, formatNumber } from '../../utils/parse';
import { isDobleValidacion } from '../../utils/stats';

export interface FichaViewProps {
  lotes: Lote[];
}

/**
 * Sub-tab 5 (`Ficha de Lote`) in `DatosPage`: searchable individual lot selector
 * over `datos.lotes` reusing `FichaLoteContent`.
 */
export function FichaView({ lotes }: FichaViewProps) {
  const { getOportunidadById, oportunidadesSegmentoIds } = useData();
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>('');
  const baseId = useId();

  const matchingLotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return lotes;
    return lotes.filter(
      (l) =>
        l.id_registro.toLowerCase().includes(q) ||
        l.titulo_publicacion.toLowerCase().includes(q) ||
        l.barrio_localidad.toLowerCase().includes(q) ||
        l.valle_corredor.toLowerCase().includes(q)
    );
  }, [lotes, search]);

  const activeLote = useMemo(() => {
    if (matchingLotes.length === 0) return null;
    if (selectedId) {
      const found = matchingLotes.find((l) => l.id_registro === selectedId);
      if (found) return found;
    }
    return matchingLotes[0];
  }, [matchingLotes, selectedId]);

  const oportunidad = activeLote ? getOportunidadById(activeLote.id_registro) : undefined;
  const dobleValidacion = oportunidad
    ? isDobleValidacion(oportunidad, oportunidadesSegmentoIds)
    : false;

  return (
    <div className="space-y-5">
      <section
        aria-label="Buscador de Ficha de Lote"
        className="rounded-xl border p-4"
        style={{
          backgroundColor: 'var(--color-surface-card)',
          borderColor: 'var(--color-border)',
        }}
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <label
              htmlFor={`${baseId}-ficha-search`}
              className="mb-1 block text-xs font-semibold"
              style={{ color: 'var(--color-ink-muted)' }}
            >
              Buscar por ID de registro, título o localidad
            </label>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                style={{ color: 'var(--color-ink-muted)' }}
              />
              <input
                id={`${baseId}-ficha-search`}
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Ej: MLA-123, Villa Giardino…"
                className="min-h-[44px] w-full rounded-lg border py-2 pl-9 pr-3 text-sm"
                style={{
                  backgroundColor: 'var(--color-surface)',
                  borderColor: 'var(--color-border)',
                  color: 'var(--color-ink)',
                }}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor={`${baseId}-ficha-select`}
              className="mb-1 block text-xs font-semibold"
              style={{ color: 'var(--color-ink-muted)' }}
            >
              Seleccionar lote ({formatNumber(matchingLotes.length)} disponibles)
            </label>
            <select
              id={`${baseId}-ficha-select`}
              value={activeLote?.id_registro ?? ''}
              onChange={(e) => setSelectedId(e.target.value)}
              disabled={matchingLotes.length === 0}
              className="min-h-[44px] w-full rounded-lg border px-3 py-2 text-sm"
              style={{
                backgroundColor: 'var(--color-surface)',
                borderColor: 'var(--color-border)',
                color: 'var(--color-ink)',
              }}
            >
              {matchingLotes.length === 0 ? (
                <option value="">Sin coincidencias</option>
              ) : (
                matchingLotes.map((l) => (
                  <option key={l.id_registro} value={l.id_registro}>
                    {l.id_registro} · {l.barrio_localidad} · {formatCurrencyUSD(l.precio_usd)} (
                    {formatNumber(l.superficie_m2)} m²)
                  </option>
                ))
              )}
            </select>
          </div>
        </div>
      </section>

      {activeLote ? (
        <section
          aria-label={`Detalle del lote ${activeLote.id_registro}`}
          className="rounded-xl border p-4 sm:p-6"
          style={{
            backgroundColor: 'var(--color-surface-card)',
            borderColor: 'var(--color-border)',
          }}
        >
          <FichaLoteContent
            lote={activeLote}
            oportunidad={oportunidad}
            isDobleValidacion={dobleValidacion}
          />
        </section>
      ) : (
        <div
          className="rounded-xl border p-8 text-center text-sm"
          style={{
            backgroundColor: 'var(--color-surface-card)',
            borderColor: 'var(--color-border)',
            color: 'var(--color-ink-muted)',
          }}
        >
          No se encontraron lotes que coincidan con la búsqueda.
        </div>
      )}
    </div>
  );
}
