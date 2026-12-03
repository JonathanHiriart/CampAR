import { useId, useState, type ReactNode } from 'react';
import { ChevronDown, RotateCcw, SlidersHorizontal } from 'lucide-react';

export interface FilterDrawerProps {
  title?: string;
  activeCount?: number;
  onReset?: () => void;
  defaultOpen?: boolean;
  children: ReactNode;
}

/**
 * Mobile-first collapsible filter container: expands as a drawer on mobile
 * and remains compactly visible on desktop (`>= 768px`).
 */
export function FilterDrawer({
  title = 'Filtros',
  activeCount = 0,
  onReset,
  defaultOpen = false,
  children,
}: FilterDrawerProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const panelId = useId();

  return (
    <section
      aria-label={title}
      className="rounded-xl border"
      style={{
        backgroundColor: 'var(--color-surface-card)',
        borderColor: 'var(--color-border)',
      }}
    >
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 md:border-b md:py-3" style={{ borderColor: 'var(--color-border)' }}>
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-controls={panelId}
          className="flex min-h-[44px] flex-1 items-center justify-between gap-2 text-left md:hidden"
          style={{ color: 'var(--color-ink)' }}
        >
          <span className="inline-flex items-center gap-2 text-sm font-semibold">
            <SlidersHorizontal
              aria-hidden="true"
              className="h-4 w-4"
              style={{ color: 'var(--color-brand-primary)' }}
            />
            <span>{title}</span>
            {activeCount > 0 ? (
              <span
                className="rounded-full px-2 py-0.5 text-xs font-bold text-white"
                style={{ backgroundColor: 'var(--color-brand-primary)' }}
              >
                {activeCount}
              </span>
            ) : null}
          </span>
          <ChevronDown
            aria-hidden="true"
            className={`h-4 w-4 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
          />
        </button>

        <div className="hidden items-center gap-2 md:flex">
          <SlidersHorizontal
            aria-hidden="true"
            className="h-4 w-4"
            style={{ color: 'var(--color-brand-primary)' }}
          />
          <h2
            className="font-display text-sm font-semibold"
            style={{ color: 'var(--color-ink)' }}
          >
            {title}
          </h2>
          {activeCount > 0 ? (
            <span
              className="rounded-full px-2 py-0.5 text-xs font-bold text-white"
              style={{ backgroundColor: 'var(--color-brand-primary)' }}
            >
              {activeCount}
            </span>
          ) : null}
        </div>

        {onReset ? (
          <button
            type="button"
            onClick={onReset}
            aria-label="Limpiar filtros"
            className="press-fluid inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold hover:opacity-80"
            style={{
              color: 'var(--color-brand-primary)',
              backgroundColor: 'var(--color-surface-muted)',
            }}
          >
            <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Limpiar</span>
          </button>
        ) : null}
      </div>

      <div
        id={panelId}
        className={`drawer-grid md:grid-rows-[1fr] md:opacity-100 ${
          isOpen ? 'grid-rows-[1fr] opacity-100 border-t' : 'grid-rows-[0fr] opacity-0'
        } md:border-t-0`}
        style={{ borderColor: 'var(--color-border)' }}
      >
        <div className="overflow-hidden">
          <div className="p-4">{children}</div>
        </div>
      </div>
    </section>
  );
}
