import type {
  FiltrosLotes,
  FiltrosOportunidades,
  HeatMatrixBanda,
  HeatMatrixCell,
  HeatMatrixData,
  LocalidadResumen,
  Lote,
  OportunidadML,
  OportunidadSortKey,
  RiesgoAmbiental,
  ValleRiesgoResumen,
} from '../types/campar';

function finiteValues(values: number[]): number[] {
  return values.filter((v) => Number.isFinite(v));
}

function nonNullNumbers(values: Array<number | null>): number[] {
  return values.filter((v): v is number => v !== null && Number.isFinite(v));
}

/**
 * Computes the median of numeric values, ignoring non-finite values.
 * Returns `0` when the array has no valid numbers.
 */
export function median(values: number[]): number {
  const valid = finiteValues(values);
  if (valid.length === 0) return 0;

  const sorted = [...valid].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Computes the arithmetic mean of numeric values, or `0` if empty.
 */
export function mean(values: number[]): number {
  const valid = finiteValues(values);
  if (valid.length === 0) return 0;
  let sum = 0;
  for (const v of valid) sum += v;
  return sum / valid.length;
}

/**
 * Computes the adjusted Fisher-Pearson sample skewness (`G1`).
 * Returns `0` when `n < 3` or variance is `0`.
 */
export function skewness(values: number[]): number {
  const valid = finiteValues(values);
  const n = valid.length;
  if (n < 3) return 0;

  const avg = mean(valid);
  let m2 = 0;
  let m3 = 0;
  for (const v of valid) {
    const diff = v - avg;
    const diff2 = diff * diff;
    m2 += diff2;
    m3 += diff2 * diff;
  }
  m2 /= n;
  m3 /= n;

  if (m2 === 0) return 0;
  const g1 = m3 / Math.pow(m2, 1.5);
  return (Math.sqrt(n * (n - 1)) / (n - 2)) * g1;
}

function extractAlignedFinitePairs(x: number[], y: number[]): [number[], number[]] {
  const len = Math.min(x.length, y.length);
  const xs: number[] = [];
  const ys: number[] = [];

  for (let i = 0; i < len; i++) {
    if (Number.isFinite(x[i]) && Number.isFinite(y[i])) {
      xs.push(x[i]);
      ys.push(y[i]);
    }
  }
  return [xs, ys];
}

/**
 * Computes Pearson linear correlation coefficient between `x` and `y`.
 * Returns `0` when fewer than 2 valid pairs exist or either variable is constant.
 */
export function pearson(x: number[], y: number[]): number {
  const [xs, ys] = extractAlignedFinitePairs(x, y);
  const n = xs.length;
  if (n < 2) return 0;

  const meanX = mean(xs);
  const meanY = mean(ys);
  let num = 0;
  let denX = 0;
  let denY = 0;

  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }

  if (denX === 0 || denY === 0) return 0;
  const r = num / Math.sqrt(denX * denY);
  return Math.max(-1, Math.min(1, r));
}

function computeFractionalRanks(values: number[]): number[] {
  const indexed = values.map((val, idx) => ({ val, idx }));
  indexed.sort((a, b) => a.val - b.val);

  const ranks = new Array<number>(values.length);
  let i = 0;
  while (i < indexed.length) {
    let j = i;
    while (j + 1 < indexed.length && indexed[j + 1].val === indexed[i].val) {
      j++;
    }
    // 1-based mid-rank for tied values
    const avgRank = (i + 1 + (j + 1)) / 2;
    for (let k = i; k <= j; k++) {
      ranks[indexed[k].idx] = avgRank;
    }
    i = j + 1;
  }
  return ranks;
}

/**
 * Computes Spearman rank correlation coefficient with tie-handling (mid-ranks).
 * Returns `0` when fewer than 2 valid pairs exist or either variable is constant.
 */
export function spearman(x: number[], y: number[]): number {
  const [xs, ys] = extractAlignedFinitePairs(x, y);
  if (xs.length < 2) return 0;
  return pearson(computeFractionalRanks(xs), computeFractionalRanks(ys));
}

function matchesSearch(lote: Lote, query: string | undefined): boolean {
  const trimmed = (query ?? '').trim().toLowerCase();
  if (!trimmed) return true;

  return (
    lote.titulo_publicacion.toLowerCase().includes(trimmed) ||
    lote.barrio_localidad.toLowerCase().includes(trimmed) ||
    lote.valle_corredor.toLowerCase().includes(trimmed) ||
    lote.id_registro.toLowerCase().includes(trimmed)
  );
}

function isWildcardFilter(value: string | undefined): boolean {
  if (!value) return true;
  const normalized = value.trim();
  return normalized === '' || normalized === 'Todos' || normalized === 'Todas';
}

function matchesCommonLoteFilters(
  lote: Lote,
  filtros: Pick<
    FiltrosLotes,
    | 'valle_corredor'
    | 'barrio_localidad'
    | 'banda_superficie'
    | 'precio_max_usd'
    | 'tiene_escritura'
    | 'tiene_agua'
    | 'tiene_luz'
    | 'busqueda'
  >
): boolean {
  if (!isWildcardFilter(filtros.valle_corredor) && lote.valle_corredor !== filtros.valle_corredor) {
    return false;
  }
  if (
    !isWildcardFilter(filtros.barrio_localidad) &&
    lote.barrio_localidad !== filtros.barrio_localidad
  ) {
    return false;
  }
  if (
    !isWildcardFilter(filtros.banda_superficie) &&
    lote.banda_superficie !== filtros.banda_superficie
  ) {
    return false;
  }
  if (
    typeof filtros.precio_max_usd === 'number' &&
    Number.isFinite(filtros.precio_max_usd) &&
    lote.precio_usd > filtros.precio_max_usd
  ) {
    return false;
  }
  if (filtros.tiene_escritura && !lote.tiene_escritura) return false;
  if (filtros.tiene_agua && !lote.tiene_agua) return false;
  if (filtros.tiene_luz && !lote.tiene_luz) return false;
  if (!matchesSearch(lote, filtros.busqueda)) return false;

  return true;
}

/**
 * Filters `Lote` rows according to the global EDA filter state.
 */
export function filterLotes(lotes: Lote[], filtros: FiltrosLotes): Lote[] {
  return lotes.filter((lote) => {
    if (!matchesCommonLoteFilters(lote, filtros)) return false;
    if (
      filtros.riesgo_ambiental &&
      filtros.riesgo_ambiental !== 'Todos' &&
      lote.riesgo_ambiental !== filtros.riesgo_ambiental
    ) {
      return false;
    }
    if (filtros.solo_oportunidades_segmento && !lote.es_oportunidad_segmento) {
      return false;
    }
    return true;
  });
}

/**
 * Returns true when an opportunity passes both ML arbitrage and segment validation ("Lista Oro").
 */
export function isDobleValidacion(
  op: Pick<OportunidadML, 'id_registro' | 'es_oportunidad_ml' | 'es_oportunidad_segmento'>,
  segmentoIds?: ReadonlySet<string>
): boolean {
  return (
    op.es_oportunidad_ml &&
    (op.es_oportunidad_segmento || Boolean(segmentoIds?.has(op.id_registro)))
  );
}

/**
 * Filters `OportunidadML` rows according to the Opportunities tab filter state.
 */
export function filterOportunidades(
  ops: OportunidadML[],
  filtros: FiltrosOportunidades,
  segmentoIds?: ReadonlySet<string>
): OportunidadML[] {
  return ops.filter((op) => {
    if (!matchesCommonLoteFilters(op, filtros)) return false;
    if (
      filtros.flag_revision &&
      filtros.flag_revision !== 'Todos' &&
      op.flag_revision !== filtros.flag_revision
    ) {
      return false;
    }
    if (filtros.solo_doble_validacion && !isDobleValidacion(op, segmentoIds)) {
      return false;
    }
    return true;
  });
}

/**
 * Returns a sorted copy of `OportunidadML` rows without mutating the input array.
 */
export function sortOportunidades(
  ops: OportunidadML[],
  sortBy: OportunidadSortKey
): OportunidadML[] {
  const copy = [...ops];
  switch (sortBy) {
    case 'precio_asc':
      return copy.sort(
        (a, b) => a.precio_usd - b.precio_usd || b.gap_arbitraje_pct - a.gap_arbitraje_pct
      );
    case 'precio_m2_asc':
      return copy.sort(
        (a, b) => a.precio_m2_usd - b.precio_m2_usd || b.gap_arbitraje_pct - a.gap_arbitraje_pct
      );
    case 'gap_desc':
    default:
      return copy.sort(
        (a, b) => b.gap_arbitraje_pct - a.gap_arbitraje_pct || a.precio_usd - b.precio_usd
      );
  }
}

function predominantRisk(bajo: number, medio: number, alto: number): RiesgoAmbiental {
  // Tie-break conservatively in favor of higher environmental risk.
  if (alto >= medio && alto >= bajo && alto > 0) return 'ALTO';
  if (medio >= bajo && medio > 0) return 'MEDIO';
  return 'BAJO';
}

function dominantValle(lotes: Lote[]): string {
  const counts = new Map<string, number>();
  for (const lote of lotes) {
    if (!lote.valle_corredor) continue;
    counts.set(lote.valle_corredor, (counts.get(lote.valle_corredor) ?? 0) + 1);
  }
  let best = '';
  let maxCount = -1;
  for (const [valle, count] of counts.entries()) {
    if (count > maxCount) {
      best = valle;
      maxCount = count;
    }
  }
  return best;
}

/**
 * Aggregates lot metrics by `barrio_localidad`, sorted by median price/m² descending.
 */
export function groupByLocalidad(lotes: Lote[]): LocalidadResumen[] {
  const byLoc = new Map<string, Lote[]>();
  for (const lote of lotes) {
    const loc = lote.barrio_localidad || 'Sin localidad';
    const bucket = byLoc.get(loc);
    if (bucket) {
      bucket.push(lote);
    } else {
      byLoc.set(loc, [lote]);
    }
  }

  const summaries: LocalidadResumen[] = [];
  for (const [barrio_localidad, group] of byLoc.entries()) {
    const n = group.length;
    let agua = 0;
    let luz = 0;
    let escritura = 0;
    let oportunidades = 0;
    let riesgo_bajo = 0;
    let riesgo_medio = 0;
    let riesgo_alto = 0;

    for (const l of group) {
      if (l.tiene_agua) agua++;
      if (l.tiene_luz) luz++;
      if (l.tiene_escritura) escritura++;
      if (l.es_oportunidad_segmento) oportunidades++;
      if (l.riesgo_ambiental === 'BAJO') riesgo_bajo++;
      else if (l.riesgo_ambiental === 'MEDIO') riesgo_medio++;
      else riesgo_alto++;
    }

    summaries.push({
      barrio_localidad,
      valle_corredor: dominantValle(group),
      n,
      mediana_precio_m2_usd: median(group.map((l) => l.precio_m2_usd)),
      mediana_pendiente_grados: median(nonNullNumbers(group.map((l) => l.pendiente_media_grados))),
      pct_agua: (agua / n) * 100,
      pct_luz: (luz / n) * 100,
      pct_escritura: (escritura / n) * 100,
      pct_oportunidades: (oportunidades / n) * 100,
      riesgo_bajo,
      riesgo_medio,
      riesgo_alto,
      riesgo_predominante: predominantRisk(riesgo_bajo, riesgo_medio, riesgo_alto),
      mediana_nps_proxy_zona: median(nonNullNumbers(group.map((l) => l.nps_proxy_zona))),
      mediana_ndvi_sombra_verano: median(nonNullNumbers(group.map((l) => l.ndvi_sombra_verano))),
    });
  }

  return summaries.sort(
    (a, b) =>
      b.mediana_precio_m2_usd - a.mediana_precio_m2_usd ||
      a.barrio_localidad.localeCompare(b.barrio_localidad, 'es')
  );
}

/**
 * Builds the `barrio_localidad × banda_superficie` matrix ordered by `banda_orden`.
 */
export function buildHeatMatrix(lotes: Lote[]): HeatMatrixData {
  if (lotes.length === 0) {
    return { localidades: [], bandas: [], cells: {} };
  }

  const bandasMap = new Map<string, number>();
  const locSet = new Set<string>();
  const grouped = new Map<string, Map<string, Lote[]>>();

  for (const lote of lotes) {
    const loc = lote.barrio_localidad || 'Sin localidad';
    const banda = lote.banda_superficie || 'Sin banda';
    locSet.add(loc);

    const existingOrder = bandasMap.get(banda);
    if (existingOrder === undefined || lote.banda_orden < existingOrder) {
      bandasMap.set(banda, lote.banda_orden);
    }

    let locMap = grouped.get(loc);
    if (!locMap) {
      locMap = new Map<string, Lote[]>();
      grouped.set(loc, locMap);
    }
    const cellLotes = locMap.get(banda);
    if (cellLotes) {
      cellLotes.push(lote);
    } else {
      locMap.set(banda, [lote]);
    }
  }

  const localidades = [...locSet].sort((a, b) => a.localeCompare(b, 'es'));
  const bandas: HeatMatrixBanda[] = [...bandasMap.entries()]
    .map(([banda_superficie, banda_orden]) => ({ banda_superficie, banda_orden }))
    .sort(
      (a, b) =>
        a.banda_orden - b.banda_orden ||
        a.banda_superficie.localeCompare(b.banda_superficie, 'es')
    );

  const cells: Record<string, Record<string, HeatMatrixCell>> = {};
  for (const loc of localidades) {
    cells[loc] = {};
    const locMap = grouped.get(loc);
    if (!locMap) continue;

    for (const bandaInfo of bandas) {
      const cellLotes = locMap.get(bandaInfo.banda_superficie);
      if (!cellLotes || cellLotes.length === 0) continue;

      const n = cellLotes.length;
      const opsCount = cellLotes.filter((l) => l.es_oportunidad_segmento).length;
      const discounts = nonNullNumbers(cellLotes.map((l) => l.descuento_vs_segmento_pct));

      cells[loc][bandaInfo.banda_superficie] = {
        barrio_localidad: loc,
        banda_superficie: bandaInfo.banda_superficie,
        banda_orden: bandaInfo.banda_orden,
        n,
        pct_oportunidades: (opsCount / n) * 100,
        descuento_promedio_pct: mean(discounts),
      };
    }
  }

  return { localidades, bandas, cells };
}

/**
 * Aggregates lot counts and median price/m² by `valle_corredor × riesgo_ambiental`.
 */
export function groupByValleRiesgo(lotes: Lote[]): ValleRiesgoResumen[] {
  const buckets = new Map<string, Lote[]>();

  for (const lote of lotes) {
    const valle = lote.valle_corredor || 'Sin valle';
    const key = `${valle}__${lote.riesgo_ambiental}`;
    const list = buckets.get(key);
    if (list) {
      list.push(lote);
    } else {
      buckets.set(key, [lote]);
    }
  }

  const result: ValleRiesgoResumen[] = [];
  for (const group of buckets.values()) {
    const first = group[0];
    result.push({
      valle_corredor: first.valle_corredor || 'Sin valle',
      riesgo_ambiental: first.riesgo_ambiental,
      riesgo_orden: first.riesgo_orden,
      n: group.length,
      mediana_precio_m2_usd: median(group.map((l) => l.precio_m2_usd)),
    });
  }

  return result.sort(
    (a, b) =>
      a.valle_corredor.localeCompare(b.valle_corredor, 'es') ||
      a.riesgo_orden - b.riesgo_orden
  );
}
