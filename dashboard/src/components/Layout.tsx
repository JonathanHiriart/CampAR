import type { ReactNode } from 'react';
import { BarChart3, RefreshCw, Sparkles } from 'lucide-react';
import { useData } from '../context/DataContext';

export type DashboardTab = 'oportunidades' | 'datos';

export interface LayoutProps {
  activeTab: DashboardTab;
  onTabChange: (tab: DashboardTab) => void;
  children: ReactNode;
}

function CamparEmblem() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 40 40"
      className="h-10 w-10 shrink-0"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <circle cx="20" cy="20" r="18" stroke="#f4f0e8" strokeWidth="1.4" opacity="0.92" />
      <path
        d="M15.5 28.5C18.5 24 21.5 18.5 24.5 11.5"
        stroke="#f4f0e8"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <path
        d="M20.2 21.2C17.8 20.6 16.4 18.8 16.6 16.8C18.8 17 20.4 18.8 20.2 21.2Z"
        stroke="#f4f0e8"
        strokeWidth="1.15"
      />
      <path
        d="M22.2 16.8C20 16.1 18.9 14.3 19.3 12.4C21.3 12.8 22.6 14.6 22.2 16.8Z"
        stroke="#f4f0e8"
        strokeWidth="1.15"
      />
      <path
        d="M20.6 22.3C23 22 24.8 20.6 25.4 18.8C23.4 18.5 21.4 19.9 20.6 22.3Z"
        stroke="#f4f0e8"
        strokeWidth="1.15"
      />
      <path
        d="M18.1 25.5C20.5 25.3 22.3 24.1 23 22.3C21 22 19 23.2 18.1 25.5Z"
        stroke="#f4f0e8"
        strokeWidth="1.15"
      />
      <path
        d="M24.2 12.6C25.8 11.8 26.8 10.6 27 9.3C25.5 9.6 24.4 10.9 24.2 12.6Z"
        stroke="#f4f0e8"
        strokeWidth="1.15"
      />
    </svg>
  );
}

/**
 * Responsive application shell with Campar by GalaxIA Canva brand identity,
 * live Google Drive sync indicator, desktop header tabs, and mobile bottom bar.
 */
export function Layout({ activeTab, onTabChange, children }: LayoutProps) {
  const { oportunidades, datos, loading, isRefreshing, reload } = useData();

  const busy = loading || isRefreshing;
  const totalOportunidades = oportunidades.length;
  const totalLotes = datos.lotes.length;

  const navItems: Array<{
    id: DashboardTab;
    label: string;
    count: number;
    Icon: typeof Sparkles;
  }> = [
    {
      id: 'oportunidades',
      label: 'Oportunidades',
      count: totalOportunidades,
      Icon: Sparkles,
    },
    {
      id: 'datos',
      label: 'Datos EDA',
      count: totalLotes,
      Icon: BarChart3,
    },
  ];

  return (
    <div
      className="min-h-screen"
      style={{
        backgroundColor: 'var(--color-surface)',
        color: 'var(--color-ink)',
      }}
    >
      <header
        className="sticky top-0 z-30 border-b shadow-sm"
        style={{
          backgroundColor: 'var(--color-brand-primary)',
          borderColor: 'rgba(244, 240, 232, 0.14)',
          color: 'var(--color-brand-cream)',
        }}
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <CamparEmblem />
            <div className="flex -translate-y-[1px] flex-wrap items-baseline gap-2">
              <span
                className="font-brand text-2xl font-bold leading-none tracking-tight"
                style={{ color: 'var(--color-brand-cream)' }}
                aria-label="CampAR"
              >
                Camp<span className="campar-wordmark-ar">ar</span>
              </span>
              <span
                className="text-xs font-medium tracking-wide"
                style={{ color: 'rgba(244, 240, 232, 0.78)' }}
              >
                by GalaxIA
              </span>
            </div>
          </div>

          <nav
            aria-label="Navegación principal"
            className="hidden items-center gap-1.5 rounded-xl border p-1 md:flex"
            style={{
              backgroundColor: 'rgba(20, 26, 20, 0.28)',
              borderColor: 'rgba(244, 240, 232, 0.16)',
            }}
          >
            {navItems.map(({ id, label, count, Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onTabChange(id)}
                  aria-current={isActive ? 'page' : undefined}
                  className="press-fluid inline-flex min-h-[40px] items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-semibold"
                  style={
                    isActive
                      ? {
                          backgroundColor: 'var(--color-brand-cream)',
                          color: 'var(--color-brand-primary)',
                        }
                      : {
                          backgroundColor: 'transparent',
                          color: 'rgba(244, 240, 232, 0.86)',
                        }
                  }
                >
                  <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                  <span
                    className="rounded-full px-2 py-0.5 text-xs font-bold"
                    style={
                      isActive
                        ? {
                            backgroundColor: 'var(--color-brand-primary)',
                            color: 'var(--color-brand-cream)',
                          }
                        : {
                            backgroundColor: 'rgba(244, 240, 232, 0.14)',
                            color: 'var(--color-brand-cream)',
                          }
                    }
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => void reload()}
            disabled={busy}
            aria-label="Actualizar datos desde Google Drive"
            className="press-fluid inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-semibold hover:opacity-95 disabled:opacity-60"
            style={{
              backgroundColor: 'rgba(244, 240, 232, 0.12)',
              borderColor: 'rgba(244, 240, 232, 0.28)',
              color: 'var(--color-brand-cream)',
            }}
          >
            <RefreshCw
              aria-hidden="true"
              className={`h-4 w-4 shrink-0 ${busy ? 'animate-spin' : ''}`}
            />
            <span className="hidden sm:inline">Actualizar datos</span>
            <span className="sm:hidden">Actualizar</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-6 md:pb-10">
        {children}
      </main>

      <nav
        aria-label="Navegación móvil"
        className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-2 border-t shadow-lg md:hidden"
        style={{
          backgroundColor: 'var(--color-brand-primary)',
          borderColor: 'rgba(244, 240, 232, 0.16)',
        }}
      >
        {navItems.map(({ id, label, count, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onTabChange(id)}
              aria-current={isActive ? 'page' : undefined}
              className="press-fluid flex min-h-[48px] flex-col items-center justify-center gap-0.5 px-2 py-2.5 text-xs font-semibold"
              style={
                isActive
                  ? {
                      color: 'var(--color-brand-primary)',
                      backgroundColor: 'var(--color-brand-cream)',
                    }
                  : {
                      color: 'rgba(244, 240, 232, 0.85)',
                      backgroundColor: 'transparent',
                    }
              }
            >
              <div className="flex items-center gap-1.5">
                <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span>{label}</span>
                <span
                  className="rounded-full px-1.5 py-0.5 text-[11px] font-bold"
                  style={
                    isActive
                      ? {
                          backgroundColor: 'var(--color-brand-primary)',
                          color: 'var(--color-brand-cream)',
                        }
                      : {
                          backgroundColor: 'rgba(244, 240, 232, 0.16)',
                          color: 'var(--color-brand-cream)',
                        }
                  }
                >
                  {count}
                </span>
              </div>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
