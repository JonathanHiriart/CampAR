import { Award, Percent, Scale, ShieldCheck, Sparkles } from 'lucide-react';
import { KpiCard } from '../../components/KpiCard';
import type { OportunidadML } from '../../types/campar';
import { formatCurrencyUSD, formatNumber, formatPercent } from '../../utils/parse';
import { isDobleValidacion, median } from '../../utils/stats';

export interface OportunidadesKpisProps {
  oportunidades: OportunidadML[];
  totalOportunidades: number;
  oportunidadesSegmentoIds: ReadonlySet<string>;
}

/**
 * Compact KPI summary strip computed over the filtered `Oportunidades_ML` records.
 */
export function OportunidadesKpis({
  oportunidades,
  totalOportunidades,
  oportunidadesSegmentoIds,
}: OportunidadesKpisProps) {
  const count = oportunidades.length;
  const hasData = count > 0;

  const medianGap = hasData
    ? median(oportunidades.map((op) => op.gap_arbitraje_pct))
    : null;
  const medianPublishedM2 = hasData
    ? median(oportunidades.map((op) => op.precio_m2_usd))
    : null;
  const medianModelM2 = hasData
    ? median(oportunidades.map((op) => op.precio_modelo_m2))
    : null;

  let okCount = 0;
  let revisarCount = 0;
  let dobleValidacionCount = 0;

  for (const op of oportunidades) {
    if (op.flag_revision === 'OK') {
      okCount++;
    } else {
      revisarCount++;
    }
    if (isDobleValidacion(op, oportunidadesSegmentoIds)) {
      dobleValidacionCount++;
    }
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <KpiCard
        title="Total Oportunidades"
        value={formatNumber(count)}
        subtitle={`de ${formatNumber(totalOportunidades)} en Oportunidades_ML`}
        icon={<Sparkles className="h-5 w-5" />}
      />

      <KpiCard
        title="Gap Arbitraje Mediano"
        value={medianGap !== null ? formatPercent(medianGap, 1) : '—'}
        subtitle="Descuento vs modelo ML"
        tone="success"
        icon={<Percent className="h-5 w-5" />}
      />

      <KpiCard
        title="Publicado vs Modelo ML"
        value={
          medianPublishedM2 !== null && medianModelM2 !== null
            ? `${formatCurrencyUSD(medianPublishedM2, 1)} vs ${formatCurrencyUSD(medianModelM2, 1)}`
            : '—'
        }
        subtitle="Mediana USD/m²"
        icon={<Scale className="h-5 w-5" />}
      />

      <KpiCard
        title="Casos OK vs REVISAR"
        value={`${formatNumber(okCount)} OK / ${formatNumber(revisarCount)} REVISAR`}
        subtitle={
          hasData
            ? `${formatPercent((okCount / count) * 100, 0)} listos para evaluar`
            : 'Sin registros'
        }
        tone={revisarCount > okCount ? 'warning' : 'success'}
        icon={<ShieldCheck className="h-5 w-5" />}
      />

      <KpiCard
        title="Doble Validación"
        value={formatNumber(dobleValidacionCount)}
        subtitle="Lista Oro (ML + Segmento)"
        tone="warning"
        icon={<Award className="h-5 w-5" />}
      />
    </div>
  );
}
