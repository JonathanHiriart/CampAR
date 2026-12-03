import { useEffect, useId } from 'react';
import { X } from 'lucide-react';
import { useData } from '../context/DataContext';
import { isDobleValidacion } from '../utils/stats';
import { FichaLoteContent } from './FichaLoteContent';

/**
 * Global responsive modal/bottom-sheet inspector connected to `selectedLoteId` in `DataContext`.
 */
export function FichaLoteModal() {
  const {
    selectedLoteId,
    closeFicha,
    getLoteById,
    getOportunidadById,
    oportunidadesSegmentoIds,
  } = useData();
  const titleId = useId();

  useEffect(() => {
    if (!selectedLoteId) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeFicha();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedLoteId, closeFicha]);

  if (!selectedLoteId) {
    return null;
  }

  const lote = getLoteById(selectedLoteId);
  const oportunidad = getOportunidadById(selectedLoteId);
  const dobleValidacion = oportunidad
    ? isDobleValidacion(oportunidad, oportunidadesSegmentoIds)
    : false;

  return (
    <div
      className="animate-backdrop-enter fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={closeFicha}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-enter flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border shadow-2xl sm:max-h-[90vh] sm:max-w-4xl sm:rounded-2xl"
        style={{
          backgroundColor: 'var(--color-surface-card)',
          borderColor: 'var(--color-border)',
        }}
      >
        <div
          className="flex items-center justify-between gap-3 border-b px-4 py-3 sm:px-6"
          style={{
            backgroundColor: 'var(--color-surface-card)',
            borderColor: 'var(--color-border)',
          }}
        >
          <div className="min-w-0">
            <h2
              id={titleId}
              className="truncate font-display text-base font-bold sm:text-lg"
              style={{ color: 'var(--color-ink)' }}
            >
              Ficha de Lote
            </h2>
            <p className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>
              Inspector individual · {selectedLoteId}
            </p>
          </div>

          <button
            type="button"
            onClick={closeFicha}
            aria-label="Cerrar ficha de lote"
            className="press-fluid inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border hover:opacity-80"
            style={{
              backgroundColor: 'var(--color-surface-muted)',
              borderColor: 'var(--color-border)',
              color: 'var(--color-ink)',
            }}
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-4 sm:p-6">
          {lote ? (
            <FichaLoteContent
              lote={lote}
              oportunidad={oportunidad}
              isDobleValidacion={dobleValidacion}
            />
          ) : (
            <div className="py-10 text-center text-sm" style={{ color: 'var(--color-ink-muted)' }}>
              No se encontró información para el lote <strong className="font-mono">{selectedLoteId}</strong>.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
