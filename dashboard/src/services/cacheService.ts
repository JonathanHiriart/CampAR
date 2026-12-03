import type { DatosDataset, OportunidadML } from '../types/campar';

export const CACHE_STORAGE_KEY = 'campar_cache_v1';
export const CACHE_VERSION = 1;

export interface CacheSnapshot {
  oportunidades: OportunidadML[];
  datos: DatosDataset;
  lastUpdated: Date | null;
}

interface StoredCachePayload {
  version: number;
  oportunidades: OportunidadML[];
  datos: DatosDataset;
  lastUpdated: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidDatosDataset(value: unknown): value is DatosDataset {
  if (!isRecord(value)) return false;
  return (
    Array.isArray(value.lotes) &&
    Array.isArray(value.infraestructura) &&
    Array.isArray(value.estrellas) &&
    Array.isArray(value.quejas) &&
    Array.isArray(value.correlaciones)
  );
}

function getStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Restores the last valid dashboard snapshot from localStorage.
 * Returns null safely if localStorage is unavailable, empty, or contains corrupted/incompatible data.
 */
export function readCache(): CacheSnapshot | null {
  const storage = getStorage();
  if (!storage) return null;

  try {
    const raw = storage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return null;

    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    if (parsed.version !== CACHE_VERSION) return null;
    if (!Array.isArray(parsed.oportunidades)) return null;
    if (!isValidDatosDataset(parsed.datos)) return null;

    let lastUpdated: Date | null = null;
    if (typeof parsed.lastUpdated === 'string' && parsed.lastUpdated.length > 0) {
      const parsedDate = new Date(parsed.lastUpdated);
      if (!Number.isNaN(parsedDate.getTime())) {
        lastUpdated = parsedDate;
      }
    }

    return {
      oportunidades: parsed.oportunidades as OportunidadML[],
      datos: parsed.datos,
      lastUpdated,
    };
  } catch {
    return null;
  }
}

/**
 * Persists a versioned dashboard snapshot in localStorage.
 * Swallows quota, serialization, or privacy-mode storage exceptions and returns false on failure.
 */
export function writeCache(snapshot: {
  oportunidades: OportunidadML[];
  datos: DatosDataset;
  lastUpdated: Date | null;
}): boolean {
  const storage = getStorage();
  if (!storage) return false;

  try {
    const payload: StoredCachePayload = {
      version: CACHE_VERSION,
      oportunidades: snapshot.oportunidades,
      datos: snapshot.datos,
      lastUpdated: snapshot.lastUpdated ? snapshot.lastUpdated.toISOString() : null,
    };
    storage.setItem(CACHE_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

/**
 * Removes the versioned dashboard snapshot from localStorage safely.
 */
export function clearCache(): void {
  const storage = getStorage();
  if (!storage) return;

  try {
    storage.removeItem(CACHE_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}
