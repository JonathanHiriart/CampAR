import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Droplets,
  FileCheck2,
  Trees,
  Waves,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { FlagRevision, RiesgoAmbiental } from '../types/campar';

const RIESGO_CONFIG: Record<
  RiesgoAmbiental,
  { color: string; bg: string; label: string }
> = {
  BAJO: {
    color: 'var(--color-risk-low)',
    bg: 'color-mix(in srgb, var(--color-risk-low) 14%, var(--color-surface-card))',
    label: 'BAJO',
  },
  MEDIO: {
    color: 'var(--color-risk-medium)',
    bg: 'var(--color-brand-accent-soft)',
    label: 'MEDIO',
  },
  ALTO: {
    color: 'var(--color-risk-high)',
    bg: 'color-mix(in srgb, var(--color-risk-high) 14%, var(--color-surface-card))',
    label: 'ALTO',
  },
};

/**
 * Environmental risk traffic-light badge (`BAJO`, `MEDIO`, `ALTO`).
 */
export function RiesgoBadge({ riesgo }: { riesgo: RiesgoAmbiental }) {
  const cfg = RIESGO_CONFIG[riesgo] ?? RIESGO_CONFIG.MEDIO;
  return (
    <span
      role="status"
      aria-label={`Riesgo ambiental: ${cfg.label}`}
      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold"
      style={{
        backgroundColor: cfg.bg,
        borderColor: cfg.color,
        color: 'var(--color-ink)',
      }}
    >
      <span
        aria-hidden="true"
        className="h-2 w-2 rounded-full"
        style={{ backgroundColor: cfg.color }}
      />
      {cfg.label}
    </span>
  );
}

/**
 * Audit revision flag badge (`OK` or `REVISAR`).
 */
export function RevisionBadge({ flag }: { flag: FlagRevision }) {
  const isOk = flag === 'OK';
  const accent = isOk ? 'var(--color-audit-ok)' : 'var(--color-audit-review)';
  const bg = isOk
    ? 'color-mix(in srgb, var(--color-audit-ok) 12%, var(--color-surface-card))'
    : 'var(--color-brand-accent-soft)';
  const Icon = isOk ? CheckCircle2 : AlertTriangle;

  return (
    <span
      aria-label={`Estado de revisión: ${flag}`}
      className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold"
      style={{
        backgroundColor: bg,
        borderColor: accent,
        color: 'var(--color-ink)',
      }}
    >
      <Icon aria-hidden="true" className="h-3.5 w-3.5" style={{ color: accent }} />
      {flag}
    </span>
  );
}

/**
 * Double-validation highlight badge ("Lista Oro") when a lot qualifies in both ML and segment checks.
 */
export function DobleValidacionBadge({ label = 'Lista Oro' }: { label?: string }) {
  return (
    <span
      aria-label={`Doble validación: ${label}`}
      className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold"
      style={{
        backgroundColor: 'var(--color-brand-accent-soft)',
        borderColor: 'var(--color-brand-accent)',
        color: 'var(--color-ink)',
      }}
    >
      <Award
        aria-hidden="true"
        className="h-3.5 w-3.5"
        style={{ color: 'var(--color-brand-accent)' }}
      />
      {label}
    </span>
  );
}

export type ServiceType = 'agua' | 'luz' | 'escritura' | 'arboleda' | 'rio';

const SERVICE_META: Record<ServiceType, { label: string; Icon: LucideIcon }> = {
  agua: { label: 'Agua', Icon: Droplets },
  luz: { label: 'Luz', Icon: Zap },
  escritura: { label: 'Escritura', Icon: FileCheck2 },
  arboleda: { label: 'Arboleda', Icon: Trees },
  rio: { label: 'Río', Icon: Waves },
};

/**
 * Compact pill showing availability of a lot attribute (Agua, Luz, Escritura, Arboleda, Río).
 */
export function ServicePill({
  service,
  available = true,
}: {
  service: ServiceType | string;
  available?: boolean;
}) {
  const key = service.trim().toLowerCase() as ServiceType;
  const meta = SERVICE_META[key] ?? {
    label: service,
    Icon: CheckCircle2,
  };
  const { Icon, label } = meta;

  return (
    <span
      aria-label={`Servicio ${label}: ${available ? 'disponible' : 'no disponible'}`}
      className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium"
      style={
        available
          ? {
              backgroundColor: 'var(--color-surface-muted)',
              borderColor: 'var(--color-brand-secondary)',
              color: 'var(--color-brand-primary)',
            }
          : {
              backgroundColor: 'var(--color-surface)',
              borderColor: 'var(--color-border)',
              color: 'var(--color-ink-muted)',
              opacity: 0.72,
            }
      }
    >
      <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
      <span>{label}</span>
    </span>
  );
}
