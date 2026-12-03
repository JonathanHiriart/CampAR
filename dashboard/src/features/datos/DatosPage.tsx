import { Suspense, lazy, useCallback, useDeferredValue, useMemo, useState } from 'react';
import { BarChart3, FileSearch, MapPinned, ShieldAlert, TrendingUp } from 'lucide-react';
import { useData } from '../../context/DataContext';
import { ErrorState } from '../../components/ErrorState';
import { LoadingSkeleton } from '../../components/LoadingSkeleton';
import type { FiltrosLotes } from '../../types/campar';
import { filterLotes } from '../../utils/stats';
import { FichaView } from './FichaView';
import { GlobalFiltersBar } from './GlobalFiltersBar';

const PanoramaView = lazy(() =>
  import('./PanoramaView').then((mod) => ({ default: mod.PanoramaView }))
);
const PrecioOportunidadView = lazy(() =>
  import('./PrecioOportunidadView').then((mod) => ({ default: mod.PrecioOportunidadView }))
);
const RiesgoServiciosView = lazy(() =>
  import('./RiesgoServiciosView').then((mod) => ({ default: mod.RiesgoServiciosView }))
);
const DemandaEdaView = lazy(() =>
  import('./DemandaEdaView').then((mod) => ({ default: mod.DemandaEdaView }))
);

type DatosSubTab = 'panorama' | 'precio' | 'riesgo' | 'demanda' | 'ficha';

const DEFAULT_FILTROS: FiltrosLotes = {
  valle_corredor: 'Todos',
  barrio_localidad: 'Todas',
  riesgo_ambiental: 'Todos',
  banda_superficie: 'Todas',
  precio_max_usd: null,
  solo_oportunidades_segmento: false,
};

const SUB_TABS: Array<{ id: DatosSubTab; label: string; Icon: typeof MapPinned }> = [
  { id: 'panorama', label: 'Panorama', Icon: MapPinned },
  { id: 'precio', label: 'Precio y Oportunidad', Icon: TrendingUp },
  { id: 'riesgo', label: 'Riesgo y Servicios', Icon: ShieldAlert },
  { id: 'demanda', label: 'Demanda y EDA', Icon: BarChart3 },
  { id: 'ficha', label: 'Ficha de Lote', Icon: FileSearch },
];

/**
 * Sección 2: `Datos EDA` shell with shared global filters over `datos.lotes` (`tipo_tabla === 'lote'`)
 * and 5 horizontally scrollable sub-tabs.
 */
export function DatosPage() {
  const { datos, loading, loadingDatos, isRefreshing, error, reload, openFicha } = useData();
  const [activeSubTab, setActiveSubTab] = useState<DatosSubTab>('panorama');
  const [filtros, setFiltros] = useState<FiltrosLotes>(DEFAULT_FILTROS);
  const deferredFiltros = useDeferredValue(filtros);

  const filteredLotes = useMemo(
    () => filterLotes(datos.lotes, deferredFiltros),
    [datos.lotes, deferredFiltros]
  );

  const handleReset = useCallback(() => setFiltros(DEFAULT_FILTROS), []);

  const isDatosLoading = loadingDatos ?? loading;

  if (isDatosLoading && datos.lotes.length === 0) {
    return <LoadingSkeleton message="Cargando dataset EDA…" />;
  }

  if (error && datos.lotes.length === 0) {
    return <ErrorState message={error} onRetry={() => void reload()} retrying={isRefreshing} />;
  }

  return (
    <div className="space-y-5">
      <div>
        <h1
          className="font-display text-2xl font-bold tracking-tight"
          style={{ color: 'var(--color-ink)' }}
        >
          Datos EDA
        </h1>
        <p className="text-sm" style={{ color: 'var(--color-ink-muted)' }}>
          Exploración del mercado de lotes, infraestructura, riesgo ambiental y demanda turística.
        </p>
      </div>

      {error ? (
        <ErrorState
          title="Error al actualizar datos"
          message={error}
          onRetry={() => void reload()}
          retrying={isRefreshing}
        />
      ) : null}

      {/* 5 sub-pestañas horizontales scrolleables en móvil */}
      <nav aria-label="Sub-vistas de Datos EDA" className="-mx-1 overflow-x-auto px-1 pb-1">
        <div
          role="tablist"
          aria-label="Vistas analíticas de Datos EDA"
          className="inline-flex min-w-full gap-1.5 rounded-xl border p-1 sm:w-auto"
          style={{
            backgroundColor: 'var(--color-surface-muted)',
            borderColor: 'var(--color-border)',
          }}
        >
          {SUB_TABS.map(({ id, label, Icon }) => {
            const isActive = activeSubTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveSubTab(id)}
                className="press-fluid inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold sm:text-sm"
                style={
                  isActive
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
                <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Barra de filtros globales compartida sobre datos.lotes */}
      <GlobalFiltersBar
        lotes={datos.lotes}
        filteredCount={filteredLotes.length}
        filtros={filtros}
        onChange={setFiltros}
        onReset={handleReset}
      />

      {/* Contenido de sub-vista activa */}
      <div key={activeSubTab} className="animate-view-enter">
        <Suspense fallback={<LoadingSkeleton message="Cargando vista analítica…" />}>
          {activeSubTab === 'panorama' ? (
            <PanoramaView
              lotes={filteredLotes}
              totalLotes={datos.lotes.length}
              onOpenFicha={openFicha}
            />
          ) : activeSubTab === 'precio' ? (
            <PrecioOportunidadView lotes={filteredLotes} onOpenFicha={openFicha} />
          ) : activeSubTab === 'riesgo' ? (
            <RiesgoServiciosView lotes={filteredLotes} />
          ) : activeSubTab === 'demanda' ? (
            <DemandaEdaView
              lotesFiltrados={filteredLotes}
              allLotes={datos.lotes}
              estrellas={datos.estrellas}
              quejas={datos.quejas}
              infraestructura={datos.infraestructura}
            />
          ) : (
            <FichaView lotes={datos.lotes} />
          )}
        </Suspense>
      </div>
    </div>
  );
}
