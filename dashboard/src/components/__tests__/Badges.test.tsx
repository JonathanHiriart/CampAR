import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  DobleValidacionBadge,
  RevisionBadge,
  RiesgoBadge,
  ServicePill,
} from '../Badges';

describe('Badges', () => {
  it('renders RiesgoBadge for BAJO, MEDIO, and ALTO with accessible labels', () => {
    const { rerender } = render(<RiesgoBadge riesgo="BAJO" />);
    expect(screen.getByLabelText(/Riesgo ambiental: BAJO/i)).toHaveTextContent('BAJO');

    rerender(<RiesgoBadge riesgo="MEDIO" />);
    expect(screen.getByLabelText(/Riesgo ambiental: MEDIO/i)).toHaveTextContent('MEDIO');

    rerender(<RiesgoBadge riesgo="ALTO" />);
    expect(screen.getByLabelText(/Riesgo ambiental: ALTO/i)).toHaveTextContent('ALTO');
  });

  it('renders RevisionBadge for OK and REVISAR', () => {
    const { rerender } = render(<RevisionBadge flag="OK" />);
    expect(screen.getByLabelText(/Estado de revisión: OK/i)).toHaveTextContent('OK');

    rerender(<RevisionBadge flag="REVISAR" />);
    expect(screen.getByLabelText(/Estado de revisión: REVISAR/i)).toHaveTextContent('REVISAR');
  });

  it('renders DobleValidacionBadge with Lista Oro text', () => {
    render(<DobleValidacionBadge />);
    expect(screen.getByLabelText(/Doble validación: Lista Oro/i)).toHaveTextContent('Lista Oro');
  });

  it('renders ServicePill for Agua, Luz, Escritura, Arboleda, and Río', () => {
    render(
      <div>
        <ServicePill service="agua" available />
        <ServicePill service="luz" available />
        <ServicePill service="escritura" available />
        <ServicePill service="arboleda" available />
        <ServicePill service="rio" available={false} />
      </div>
    );

    expect(screen.getByLabelText(/Servicio Agua: disponible/i)).toHaveTextContent('Agua');
    expect(screen.getByLabelText(/Servicio Luz: disponible/i)).toHaveTextContent('Luz');
    expect(screen.getByLabelText(/Servicio Escritura: disponible/i)).toHaveTextContent('Escritura');
    expect(screen.getByLabelText(/Servicio Arboleda: disponible/i)).toHaveTextContent('Arboleda');
    expect(screen.getByLabelText(/Servicio Río: no disponible/i)).toHaveTextContent('Río');
  });
});
