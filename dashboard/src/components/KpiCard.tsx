import type { ReactNode } from 'react';

export type KpiTone = 'default' | 'success' | 'warning' | 'danger';

export interface KpiCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  badge?: ReactNode;
  icon?: ReactNode;
  tone?: KpiTone;
  className?: string;
}

const TONE_ACCENT: Record<KpiTone, string> = {
  default: 'var(--color-brand-primary)',
  success: 'var(--color-risk-low)',
  warning: 'var(--color-brand-accent)',
  danger: 'var(--color-risk-high)',
};

const TONE_ICON_BG: Record<KpiTone, string> = {
  default: 'var(--color-surface-muted)',
  success: 'color-mix(in srgb, var(--color-risk-low) 12%, transparent)',
  warning: 'var(--color-brand-accent-soft)',
  danger: 'color-mix(in srgb, var(--color-risk-high) 12%, transparent)',
};

/**
 * Clean KPI summary card using CampAR surface, ink, and semantic tokens.
 */
export function KpiCard({
  title,
  value,
  subtitle,
  badge,
  icon,
  tone = 'default',
  className = '',
}: KpiCardProps) {
  const accentColor = TONE_ACCENT[tone];
  const iconBg = TONE_ICON_BG[tone];

  return (
    <section
      aria-label={title}
      className={`card-fluid rounded-xl border p-4 shadow-xs ${className}`}
      style={{
        backgroundColor: 'var(--color-surface-card)',
        borderColor: 'var(--color-border)',
        borderTopWidth: '3px',
        borderTopColor: accentColor,
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p
            className="text-xs font-semibold uppercase tracking-wide"
            style={{ color: 'var(--color-ink-muted)' }}
          >
            {title}
          </p>
          <p
            className="mt-1.5 font-display text-2xl font-bold leading-tight tracking-tight tabular-nums"
            style={{ color: 'var(--color-ink)' }}
          >
            {value}
          </p>
        </div>
        {icon ? (
          <div
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg"
            style={{ backgroundColor: iconBg, color: accentColor }}
          >
            {icon}
          </div>
        ) : null}
      </div>

      {(subtitle || badge) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          {subtitle ? (
            <p className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>
              {subtitle}
            </p>
          ) : (
            <span />
          )}
          {badge ? <div className="shrink-0">{badge}</div> : null}
        </div>
      )}
    </section>
  );
}
