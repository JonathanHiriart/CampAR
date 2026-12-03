import { describe, it, expect } from 'vitest';
import {
  parseNumber,
  parseBool,
  parseCoords,
  sanitizeExternalUrl,
  sanitizeTopicLabel,
  formatCurrencyUSD,
  formatNumber,
  formatPercent,
} from '../parse';

describe('parseNumber', () => {
  it('parses integers, dot decimals, comma decimals, and negatives', () => {
    expect(parseNumber('7500')).toBe(7500);
    expect(parseNumber('3.75')).toBe(3.75);
    expect(parseNumber('77,5')).toBe(77.5);
    expect(parseNumber('-5.92')).toBe(-5.92);
    expect(parseNumber('03.01')).toBe(3.01);
    expect(parseNumber('1.234,56')).toBe(1234.56);
    expect(parseNumber('1,234.56')).toBe(1234.56);
    expect(parseNumber(0)).toBe(0);
    expect(parseNumber('0')).toBe(0);
  });

  it('returns null for empty, nullish, or invalid values', () => {
    expect(parseNumber('')).toBeNull();
    expect(parseNumber('   ')).toBeNull();
    expect(parseNumber(null)).toBeNull();
    expect(parseNumber(undefined)).toBeNull();
    expect(parseNumber('NaN')).toBeNull();
    expect(parseNumber('abc')).toBeNull();
    expect(parseNumber(Infinity)).toBeNull();
  });
});

describe('parseBool', () => {
  it('parses TRUE/FALSE and 1/0 variants', () => {
    expect(parseBool(true)).toBe(true);
    expect(parseBool(false)).toBe(false);
    expect(parseBool('TRUE')).toBe(true);
    expect(parseBool('true')).toBe(true);
    expect(parseBool('1')).toBe(true);
    expect(parseBool(1)).toBe(true);
    expect(parseBool('FALSE')).toBe(false);
    expect(parseBool('false')).toBe(false);
    expect(parseBool('0')).toBe(false);
    expect(parseBool(0)).toBe(false);
    expect(parseBool('')).toBe(false);
    expect(parseBool(null)).toBe(false);
  });
});

describe('parseCoords', () => {
  it('parses precise lat_eff and lon_eff', () => {
    expect(parseCoords('-31.059642', '-64.480527')).toEqual({
      lat: -31.059642,
      lon: -64.480527,
    });
  });

  it('prefers precise coordenadas_gmaps when lat_eff/lon_eff are rounded integers', () => {
    expect(parseCoords('-32', '-65', '-31.842349,-64.553618')).toEqual({
      lat: -31.842349,
      lon: -64.553618,
    });
  });

  it('falls back to coordenadas_gmaps when lat_eff/lon_eff are empty', () => {
    expect(parseCoords('', '', '-31.951179, -64.530714')).toEqual({
      lat: -31.951179,
      lon: -64.530714,
    });
  });

  it('returns null when coordinates are missing or out of bounds', () => {
    expect(parseCoords('', '', '')).toBeNull();
    expect(parseCoords('95', '-64')).toBeNull();
    expect(parseCoords('-31', '200')).toBeNull();
    expect(parseCoords(null, null, 'invalid')).toBeNull();
  });
});

describe('sanitizeExternalUrl', () => {
  it('accepts valid https:// and http:// URLs for MercadoLibre and Google Maps', () => {
    const ml =
      'https://terreno.mercadolibre.com.ar/MLA-4071118058-huerta-grande-lote-en-barrio-romerillo-_JM';
    const maps = 'https://www.google.com/maps/search/?api=1&query=-31.0596425,-64.4805272';
    expect(sanitizeExternalUrl(ml)).toBe(ml);
    expect(sanitizeExternalUrl(maps)).toBe(maps);
    expect(sanitizeExternalUrl('http://example.com/path')).toBe('http://example.com/path');
  });

  it('rejects unsafe schemes such as javascript:, data:, vbscript:, file: and invalid URLs', () => {
    expect(sanitizeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeExternalUrl('  JaVaScRiPt:alert(document.cookie) ')).toBeNull();
    expect(sanitizeExternalUrl('java\nscript:alert(1)')).toBeNull();
    expect(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(sanitizeExternalUrl('vbscript:msgbox(1)')).toBeNull();
    expect(sanitizeExternalUrl('file:///etc/passwd')).toBeNull();
    expect(sanitizeExternalUrl('/relative/path')).toBeNull();
    expect(sanitizeExternalUrl('')).toBeNull();
    expect(sanitizeExternalUrl(null)).toBeNull();
  });
});

describe('sanitizeTopicLabel', () => {
  it('removes stray br tokens and HTML <br> tags from NLP topics', () => {
    expect(sanitizeTopicLabel('br, atencion, dia, mala, rio')).toBe('atencion, dia, mala, rio');
    expect(sanitizeTopicLabel('banos, recomiendo, habia, br, ir')).toBe(
      'banos, recomiendo, habia, ir'
    );
    expect(sanitizeTopicLabel('Cluster #1: br, atencion, dia, mala, rio')).toBe(
      'Cluster #1: atencion, dia, mala, rio'
    );
    expect(sanitizeTopicLabel('<br>agua, <br/>luz, br')).toBe('agua, luz');
    expect(sanitizeTopicLabel('lindo, rio, complejo, preparado, parcelas')).toBe(
      'lindo, rio, complejo, preparado, parcelas'
    );
    expect(sanitizeTopicLabel('')).toBe('');
    expect(sanitizeTopicLabel(null)).toBe('');
  });
});

describe('formatting helpers', () => {
  it('formats USD currency, numbers, and percentages consistently', () => {
    expect(formatCurrencyUSD(7500)).toBe('US$ 7.500');
    expect(formatCurrencyUSD(12.5, 2)).toBe('US$ 12,5');
    expect(formatCurrencyUSD(null)).toBe('—');

    expect(formatNumber(894)).toBe('894');
    expect(formatNumber(1200)).toBe('1.200');
    expect(formatNumber(21.43, 2)).toBe('21,43');
    expect(formatNumber(undefined)).toBe('—');

    expect(formatPercent(62.08, 1)).toBe('62,1%');
    expect(formatPercent(75, 0)).toBe('75%');
    expect(formatPercent(null)).toBe('—');
  });
});
