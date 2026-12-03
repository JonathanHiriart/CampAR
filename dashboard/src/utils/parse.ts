import type { Coordenadas } from '../types/campar';

/**
 * Parses a numeric value safely, supporting both dot and comma decimals,
 * thousands separators, and returning `null` for empty or invalid inputs.
 */
export function parseNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }

  const trimmed = String(value).trim();
  if (!trimmed) return null;

  let normalized = trimmed.replace(/\s+/g, '');
  const lastComma = normalized.lastIndexOf(',');
  const lastDot = normalized.lastIndexOf('.');

  if (lastComma !== -1 && lastDot !== -1) {
    // Both separators present: the rightmost one is the decimal separator.
    if (lastComma > lastDot) {
      normalized = normalized.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = normalized.replace(/,/g, '');
    }
  } else if (lastComma !== -1) {
    normalized = normalized.replace(',', '.');
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Parses boolean representations (`TRUE`/`FALSE`, `1`/`0`, `true`/`false`).
 */
export function parseBool(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value === 1;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    return normalized === 'true' || normalized === '1' || normalized === 'si' || normalized === 'sí' || normalized === 'yes';
  }
  return false;
}

function isValidCoordPair(lat: number | null, lon: number | null): lat is number {
  return (
    lat !== null &&
    lon !== null &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

function parseCoordsPairString(raw: unknown): Coordenadas | null {
  if (raw === null || raw === undefined) return null;
  const text = String(raw).trim();
  if (!text) return null;

  const parts = text.split(',');
  if (parts.length !== 2) return null;

  const lat = parseNumber(parts[0]);
  const lon = parseNumber(parts[1]);
  if (!isValidCoordPair(lat, lon) || lon === null) return null;

  return { lat, lon };
}

/**
 * Parses latitude/longitude from `lat_eff`/`lon_eff` or `coordenadas_gmaps`.
 * Prefers `coordenadas_gmaps` when `lat_eff`/`lon_eff` are missing or rounded integers
 * (as in the `Datos` tab where `lat_eff`/`lon_eff` are rounded to whole degrees).
 */
export function parseCoords(
  latRaw: unknown,
  lonRaw: unknown,
  coordsGmaps?: unknown
): Coordenadas | null {
  const lat = parseNumber(latRaw);
  const lon = parseNumber(lonRaw);
  const gmaps = parseCoordsPairString(coordsGmaps);

  if (isValidCoordPair(lat, lon) && lon !== null) {
    if (gmaps && Number.isInteger(lat) && Number.isInteger(lon)) {
      return gmaps;
    }
    return { lat, lon };
  }

  return gmaps;
}

/**
 * Validates external URLs, permitting only `https:` and `http:` schemes.
 * Rejects `javascript:`, `data:`, `vbscript:`, `file:`, relative paths, and malformed URLs.
 */
export function sanitizeExternalUrl(url: unknown): string | null {
  if (typeof url !== 'string') return null;

  // Strip ASCII control characters (e.g., embedded newlines) before trimming/checking.
  // eslint-disable-next-line no-control-regex
  const cleaned = url.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!cleaned) return null;

  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Removes residual HTML `<br>` tags and standalone `br` tokens from NLP topic labels.
 */
export function sanitizeTopicLabel(label: unknown): string {
  if (label === null || label === undefined) return '';
  const raw = String(label).trim();
  if (!raw) return '';

  return raw
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/(^|[:\s,])br(?=\s*,|\s*$)/gi, '$1')
    .replace(/\s*,\s*,+/g, ',')
    .replace(/:\s*,+/g, ': ')
    .replace(/^[\s,]+|[\s,]+$/g, '')
    .replace(/\s*,\s*/g, ', ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Formats a numeric value using `es-AR` locale conventions, or `'—'` when nullish.
 */
export function formatNumber(value: number | null | undefined, decimals = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  return new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(value);
}

/**
 * Formats a USD monetary amount as `US$ <amount>`, or `'—'` when nullish.
 */
export function formatCurrencyUSD(value: number | null | undefined, decimals = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  return `US$ ${formatNumber(value, decimals)}`;
}

/**
 * Formats a percentage value (0–100 scale) as `<num>%`, or `'—'` when nullish.
 */
export function formatPercent(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  return `${formatNumber(value, decimals)}%`;
}
