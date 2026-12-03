export interface LoadingSkeletonProps {
  message?: string;
  cards?: number;
}

/**
 * Accessible loading placeholder matching the KPI + main panel dashboard rhythm.
 */
export function LoadingSkeleton({
  message = 'Cargando datos en vivo…',
  cards = 4,
}: LoadingSkeletonProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={message}
      className="space-y-6"
    >
      <span className="sr-only">{message}</span>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: cards }).map((_, idx) => (
          <div
            key={idx}
            className="animate-pulse rounded-xl border p-4"
            style={{
              backgroundColor: 'var(--color-surface-card)',
              borderColor: 'var(--color-border)',
            }}
          >
            <div
              className="h-3 w-24 rounded"
              style={{ backgroundColor: 'var(--color-surface-muted)' }}
            />
            <div
              className="mt-3 h-7 w-32 rounded"
              style={{ backgroundColor: 'var(--color-surface-muted)' }}
            />
            <div
              className="mt-3 h-3 w-20 rounded"
              style={{ backgroundColor: 'var(--color-surface-muted)' }}
            />
          </div>
        ))}
      </div>

      <div
        className="animate-pulse rounded-xl border p-6"
        style={{
          backgroundColor: 'var(--color-surface-card)',
          borderColor: 'var(--color-border)',
        }}
      >
        <div
          className="h-5 w-48 rounded"
          style={{ backgroundColor: 'var(--color-surface-muted)' }}
        />
        <div className="mt-4 space-y-3">
          <div
            className="h-10 w-full rounded"
            style={{ backgroundColor: 'var(--color-surface-muted)' }}
          />
          <div
            className="h-10 w-full rounded"
            style={{ backgroundColor: 'var(--color-surface-muted)' }}
          />
          <div
            className="h-10 w-3/4 rounded"
            style={{ backgroundColor: 'var(--color-surface-muted)' }}
          />
        </div>
      </div>
    </div>
  );
}
