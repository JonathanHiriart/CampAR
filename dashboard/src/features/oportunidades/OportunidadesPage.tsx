import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { List, Map as MapIcon } from 'lucide-react';
import { useData } from '../../context/DataContext';
import { ErrorState } from '../../components/ErrorState';
import { LoadingSkeleton } from '../../components/LoadingSkeleton';
import type { FiltrosOportunidades, OportunidadSortKey } from '../../types/campar';
import { formatNumber } from '../../utils/parse';
import { filterOportunidades, sortOportunidades } from '../../utils/stats';
import { OportunidadesFilters } from './OportunidadesFilters';
import { OportunidadesKpis } from './OportunidadesKpis';
import { OportunidadesList } from './OportunidadesList';
import { OportunidadesMap } from './OportunidadesMap';

const DEFAULT_FILTROS: FiltrosOportunidades = {
  busqueda: '',
  valle_corredor: 'Todos',
  barrio_localidad: 'Todas',
  banda_superficie: 'Todas',
  flag_revision: 'Todos',
  precio_max_usd: null,
  tiene_escritura: false,
  tiene_agua: false,
  tiene_luz: false,
  solo_doble_validacion: false,
};

type MobileViewMode = 'lista' | 'mapa';

/**
 * Primary operational section fed exclusively by `Oportunidades_ML`.
 * Provides mobile Mapa/Lista segmented toggle and desktop synchronized split-view.
 */
export function OportunidadesPage() {
  const {
    oportunidades,
    loading,
    isRefreshing,
    error,
    reload,
    openFicha,
    oportunidadesSegmentoIds,
  } = useData();

  const [filtros, setFiltros] = useState<FiltrosOportunidades>(DEFAULT_FILTROS);
  const [sortBy, setSortBy] = useState<OportunidadSortKey>('gap_desc');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<MobileViewMode>('lista');

  const deferredFiltros = useDeferredValue(filtros);
  const deferredSortBy = useDeferredValue(sortBy);

  const filteredAndSorted = useMemo(() => {
    const filtered = filterOportunidades(oportunidades, deferredFiltros, oportunidadesSegmentoIds);
    return sortOportunidades(filtered, deferredSortBy);
  }, [oportunidades, deferredFiltros, deferredSortBy, oportunidadesSegmentoIds]);

  const mappableCount = useMemo(
    () =>
      filteredAndSorted.filter(
        (op) =>
          op.lat !== null &&
          op.lon !== null &&
          Number.isFinite(op.lat) &&
          Number.isFinite(op.lon)
      ).length,
    [filteredAndSorted]
  );

  const effectiveSelectedId = useMemo(() => {
    if (!selectedId) return null;
    return filteredAndSorted.some((op) => op.id_registro === selectedId) ? selectedId : null;
  }, [filteredAndSorted, selectedId]);

  const handleReset = useCallback(() => {
    setFiltros(DEFAULT_FILTROS);
    setSortBy('gap_desc');
  }, []);

  const handleLocateOnMap = useCallback((id: string) => {
    setSelectedId(id);
    setMobileView('mapa');
  }, []);

  const handleOpenFicha = useCallback(
    (id: string) => {
      setSelectedId(id);
      openFicha(id);
    },
    [openFicha]
  );

  if (loading && oportunidades.length === 0) {
    return <LoadingSkeleton message="Cargando oportunidades ML…" />;
  }

  if (error && oportunidades.length === 0) {
    return <ErrorState message={error} onRetry={() => void reload()} retrying={isRefreshing} />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1
            className="font-display text-2xl font-bold tracking-tight"
            style={{ color: 'var(--color-ink)' }}
          >
            Oportunidades
          </h1>
          <p className="text-sm" style={{ color: 'var(--color-ink-muted)' }}>
            Candidatos de arbitraje ML en Sierras de Córdoba.
          </p>
        </div>
      </div>

      {error ? (
        <ErrorState
          title="Error al actualizar datos"
          message={error}
          onRetry={() => void reload()}
          retrying={isRefreshing}
        />
      ) : null}

      <OportunidadesKpis
        oportunidades={filteredAndSorted}
        totalOportunidades={oportunidades.length}
        oportunidadesSegmentoIds={oportunidadesSegmentoIds}
      />

      <OportunidadesFilters
        oportunidades={oportunidades}
        filtros={filtros}
        sortBy={sortBy}
        onChange={setFiltros}
        onSortChange={setSortBy}
        onReset={handleReset}
      />

      <div
        role="group"
        aria-label="Vista móvil de oportunidades"
        className="grid grid-cols-2 gap-1.5 rounded-xl border p-1 lg:hidden"
        style={{
          backgroundColor: 'var(--color-surface-muted)',
          borderColor: 'var(--color-border)',
        }}
      >
        <button
          type="button"
          onClick={() => setMobileView('lista')}
          aria-pressed={mobileView === 'lista'}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors"
          style={
            mobileView === 'lista'
              ? {
                  backgroundColor: 'var(--color-brand-primary)',
                  color: '#ffffff',
                }
              : {
                  backgroundColor: 'transparent',
                  color: 'var(--color-ink)',
                }
          }
        >
          <List aria-hidden="true" className="h-4 w-4" />
          <span>Lista ({formatNumber(filteredAndSorted.length)})</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileView('mapa')}
          aria-pressed={mobileView === 'mapa'}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors"
          style={
            mobileView === 'mapa'
              ? {
                  backgroundColor: 'var(--color-brand-primary)',
                  color: '#ffffff',
                }
              : {
                  backgroundColor: 'transparent',
                  color: 'var(--color-ink)',
                }
          }
        >
          <MapIcon aria-hidden="true" className="h-4 w-4" />
          <span>Mapa ({formatNumber(mappableCount)})</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        <div
          className={`${
            mobileView === 'mapa' ? 'block' : 'hidden lg:block'
          } lg:sticky lg:top-24 lg:col-span-6`}
        >
          <OportunidadesMap
            oportunidades={filteredAndSorted}
            selectedId={effectiveSelectedId}
            onSelect={setSelectedId}
            onOpenFicha={handleOpenFicha}
            oportunidadesSegmentoIds={oportunidadesSegmentoIds}
            isVisible={mobileView === 'mapa'}
          />
        </div>

        <div
          className={`${
            mobileView === 'lista' ? 'block' : 'hidden lg:block'
          } lg:col-span-6 lg:max-h-[calc(100vh-10rem)] lg:overflow-y-auto lg:pr-1`}
        >
          <OportunidadesList
            oportunidades={filteredAndSorted}
            totalCount={oportunidades.length}
            selectedId={effectiveSelectedId}
            onLocateOnMap={handleLocateOnMap}
            onOpenFicha={handleOpenFicha}
            onResetFilters={handleReset}
            oportunidadesSegmentoIds={oportunidadesSegmentoIds}
          />
        </div>
      </div>
    </div>
  );
}
