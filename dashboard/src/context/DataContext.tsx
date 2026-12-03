import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { readCache, writeCache, type CacheSnapshot } from '../services/cacheService';
import { fetchDatosLive, fetchOportunidadesLive } from '../services/sheetsService';
import type { DatosDataset, Lote, OportunidadML } from '../types/campar';

const EMPTY_DATOS: DatosDataset = {
  lotes: [],
  infraestructura: [],
  estrellas: [],
  quejas: [],
  correlaciones: [],
};

function toErrorMessage(err: unknown): string {
  return err instanceof Error && err.message
    ? err.message
    : 'No se pudieron cargar los datos en vivo desde Google Drive.';
}

export interface DataContextValue {
  oportunidades: OportunidadML[];
  datos: DatosDataset;
  loading: boolean;
  loadingDatos?: boolean;
  isRefreshing: boolean;
  error: string | null;
  lastUpdated: Date | null;
  reload: () => Promise<void>;
  selectedLoteId: string | null;
  openFicha: (id: string) => void;
  closeFicha: () => void;
  getLoteById: (id: string) => Lote | undefined;
  getOportunidadById: (id: string) => OportunidadML | undefined;
  oportunidadesSegmentoIds: Set<string>;
}

const DataContext = createContext<DataContextValue | undefined>(undefined);

/**
 * Provides live Google Sheets data (`Oportunidades_ML` and `Datos`),
 * stale-while-revalidate localStorage hydration, progressive independent loading,
 * error recovery, and ficha selection state.
 */
export function DataProvider({ children }: { children: ReactNode }) {
  const [initialCache] = useState<CacheSnapshot | null>(() => readCache());

  const [oportunidades, setOportunidades] = useState<OportunidadML[]>(
    () => initialCache?.oportunidades ?? []
  );
  const [datos, setDatos] = useState<DatosDataset>(() => initialCache?.datos ?? EMPTY_DATOS);
  const [loading, setLoading] = useState<boolean>(() => !initialCache);
  const [loadingDatos, setLoadingDatos] = useState<boolean>(() => !initialCache);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(() => Boolean(initialCache));
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(
    () => initialCache?.lastUpdated ?? null
  );
  const [selectedLoteId, setSelectedLoteId] = useState<string | null>(null);

  const hasLoadedOnceRef = useRef(Boolean(initialCache));
  const hasLoadedDatosRef = useRef(Boolean(initialCache));
  const requestIdRef = useRef(0);
  const mountedRef = useRef(true);
  const oportunidadesRef = useRef<OportunidadML[]>(initialCache?.oportunidades ?? []);
  const datosRef = useRef<DatosDataset>(initialCache?.datos ?? EMPTY_DATOS);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadData = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    const isStale = () => !mountedRef.current || requestId !== requestIdRef.current;

    if (hasLoadedOnceRef.current) {
      setIsRefreshing(true);
    } else {
      setLoading(true);
    }

    if (!hasLoadedDatosRef.current) {
      setLoadingDatos(true);
    }
    setError(null);

    const opPromise = fetchOportunidadesLive(true)
      .then((nextOportunidades) => {
        if (isStale()) return { ok: false as const };
        oportunidadesRef.current = nextOportunidades;
        const now = new Date();
        setOportunidades(nextOportunidades);
        setLastUpdated(now);
        setLoading(false);
        hasLoadedOnceRef.current = true;
        return { ok: true as const, now };
      })
      .catch((err: unknown) => {
        if (isStale()) return { ok: false as const };
        setError((prev) => prev ?? toErrorMessage(err));
        setLoading(false);
        return { ok: false as const };
      });

    const datosPromise = fetchDatosLive(true)
      .then((nextDatos) => {
        if (isStale()) return { ok: false as const };
        datosRef.current = nextDatos;
        const now = new Date();
        setDatos(nextDatos);
        setLastUpdated(now);
        setLoadingDatos(false);
        hasLoadedDatosRef.current = true;
        return { ok: true as const, now };
      })
      .catch((err: unknown) => {
        if (isStale()) return { ok: false as const };
        setError((prev) => prev ?? toErrorMessage(err));
        setLoadingDatos(false);
        return { ok: false as const };
      });

    const [opResult, datosResult] = await Promise.all([opPromise, datosPromise]);

    if (isStale()) {
      return;
    }

    if (opResult.ok && datosResult.ok) {
      writeCache({
        oportunidades: oportunidadesRef.current,
        datos: datosRef.current,
        lastUpdated: datosResult.now,
      });
    } else if (opResult.ok && hasLoadedDatosRef.current) {
      writeCache({
        oportunidades: oportunidadesRef.current,
        datos: datosRef.current,
        lastUpdated: opResult.now,
      });
    } else if (datosResult.ok && hasLoadedOnceRef.current) {
      writeCache({
        oportunidades: oportunidadesRef.current,
        datos: datosRef.current,
        lastUpdated: datosResult.now,
      });
    }

    setLoading(false);
    setLoadingDatos(false);
    setIsRefreshing(false);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openFicha = useCallback((id: string) => {
    setSelectedLoteId(id);
  }, []);

  const closeFicha = useCallback(() => {
    setSelectedLoteId(null);
  }, []);

  const oportunidadesMap = useMemo(() => {
    const map = new Map<string, OportunidadML>();
    for (const item of oportunidades) {
      map.set(item.id_registro, item);
    }
    return map;
  }, [oportunidades]);

  const lotesMap = useMemo(() => {
    const map = new Map<string, Lote>();
    for (const item of datos.lotes) {
      map.set(item.id_registro, item);
    }
    return map;
  }, [datos.lotes]);

  const getLoteById = useCallback(
    (id: string): Lote | undefined => lotesMap.get(id) ?? oportunidadesMap.get(id),
    [lotesMap, oportunidadesMap]
  );

  const getOportunidadById = useCallback(
    (id: string): OportunidadML | undefined => oportunidadesMap.get(id),
    [oportunidadesMap]
  );

  const oportunidadesSegmentoIds = useMemo(() => {
    const ids = new Set<string>();
    for (const lote of datos.lotes) {
      if (lote.es_oportunidad_segmento) {
        ids.add(lote.id_registro);
      }
    }
    for (const op of oportunidades) {
      if (op.es_oportunidad_segmento) {
        ids.add(op.id_registro);
      }
    }
    return ids;
  }, [datos.lotes, oportunidades]);

  const value = useMemo<DataContextValue>(
    () => ({
      oportunidades,
      datos,
      loading,
      loadingDatos,
      isRefreshing,
      error,
      lastUpdated,
      reload: loadData,
      selectedLoteId,
      openFicha,
      closeFicha,
      getLoteById,
      getOportunidadById,
      oportunidadesSegmentoIds,
    }),
    [
      oportunidades,
      datos,
      loading,
      loadingDatos,
      isRefreshing,
      error,
      lastUpdated,
      loadData,
      selectedLoteId,
      openFicha,
      closeFicha,
      getLoteById,
      getOportunidadById,
      oportunidadesSegmentoIds,
    ]
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) {
    throw new Error('useData debe utilizarse dentro de un DataProvider.');
  }
  return ctx;
}
