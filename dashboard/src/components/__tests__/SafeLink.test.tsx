import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SafeLink } from '../SafeLink';

describe('SafeLink', () => {
  it('renders external https link with target=_blank and rel=noopener noreferrer', () => {
    render(
      <SafeLink href="https://inmuebles.mercadolibre.com.ar/MLA-123" ariaLabel="Ver publicación">
        Ver aviso
      </SafeLink>
    );

    const link = screen.getByRole('link', { name: 'Ver publicación' });
    expect(link).toHaveAttribute('href', 'https://inmuebles.mercadolibre.com.ar/MLA-123');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(link.className).toContain('min-h-[44px]');
  });

  it('blocks unsafe schemes such as javascript: and data:', () => {
    const { container, rerender } = render(
      <SafeLink href="javascript:alert(1)">Peligroso</SafeLink>
    );
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(container.textContent).toBe('');

    rerender(
      <SafeLink href="data:text/html,<script>alert(1)</script>" fallbackText="Sin enlace">
        Peligroso
      </SafeLink>
    );
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText('Sin enlace')).toBeInTheDocument();
  });

  it('renders nothing when href is null or empty without fallback', () => {
    const { container } = render(<SafeLink href={null}>Vacío</SafeLink>);
    expect(container.firstChild).toBeNull();
  });
});
