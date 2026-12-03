import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { KpiCard } from '../KpiCard';
import { LoadingSkeleton } from '../LoadingSkeleton';
import { ErrorState } from '../ErrorState';
import { FilterDrawer } from '../FilterDrawer';

describe('Shared UI components', () => {
  it('renders KpiCard with title, value, subtitle, badge, and semantic tone', () => {
    render(
      <KpiCard
        title="Oportunidades activas"
        value="42"
        subtitle="Sobre 1.200 lotes"
        badge={<span>ML + Segmento</span>}
        tone="success"
      />
    );

    expect(screen.getByRole('region', { name: 'Oportunidades activas' })).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
    expect(screen.getByText('Sobre 1.200 lotes')).toBeInTheDocument();
    expect(screen.getByText('ML + Segmento')).toBeInTheDocument();
  });

  it('renders LoadingSkeleton with accessible status role', () => {
    render(<LoadingSkeleton message="Sincronizando hojas" />);
    expect(screen.getByRole('status', { name: 'Sincronizando hojas' })).toBeInTheDocument();
  });

  it('renders ErrorState with alert role and retry button', () => {
    const onRetry = vi.fn();

    render(<ErrorState message="No se pudo conectar con Drive" onRetry={onRetry} />);

    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo conectar con Drive');
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('toggles FilterDrawer on mobile and calls onReset', () => {
    const onReset = vi.fn();

    render(
      <FilterDrawer title="Filtros" activeCount={2} onReset={onReset}>
        <label>
          Valle
          <input type="text" />
        </label>
      </FilterDrawer>
    );

    const toggleBtn = screen.getByRole('button', { name: /^Filtros/i });
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(screen.getByRole('button', { name: /Limpiar filtros/i }));
    expect(onReset).toHaveBeenCalledTimes(1);
  });
});
