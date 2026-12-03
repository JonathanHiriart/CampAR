import { AlertCircle, RefreshCw } from 'lucide-react';

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retrying?: boolean;
}

/**
 * Accessible error banner/card with a mobile-friendly retry action.
 */
export function ErrorState({
  title = 'Error al cargar los datos',
  message,
  onRetry,
  retrying = false,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      aria-live="assertive"
      className="rounded-xl border p-5 shadow-xs"
      style={{
        backgroundColor: 'var(--color-surface-card)',
        borderColor: 'var(--color-risk-high)',
      }}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <AlertCircle
            aria-hidden="true"
            className="mt-0.5 h-5 w-5 shrink-0"
            style={{ color: 'var(--color-risk-high)' }}
          />
          <div>
            <h2
              className="font-display text-base font-semibold"
              style={{ color: 'var(--color-ink)' }}
            >
              {title}
            </h2>
            <p className="mt-1 text-sm" style={{ color: 'var(--color-ink-muted)' }}>
              {message}
            </p>
          </div>
        </div>

        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            disabled={retrying}
            aria-label="Reintentar carga de datos"
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white transition-colors disabled:opacity-60"
            style={{ backgroundColor: 'var(--color-brand-primary)' }}
          >
            <RefreshCw
              aria-hidden="true"
              className={`h-4 w-4 ${retrying ? 'animate-spin' : ''}`}
            />
            <span>{retrying ? 'Reintentando…' : 'Reintentar'}</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}
