import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react';
import App from './App';
import * as sheetsService from './services/sheetsService';

describe('App', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders CampAR shell inside main landmark and switches between Oportunidades and Datos EDA', async () => {
    vi.spyOn(sheetsService, 'fetchOportunidadesLive').mockResolvedValue([]);
    vi.spyOn(sheetsService, 'fetchDatosLive').mockResolvedValue({
      lotes: [],
      infraestructura: [],
      estrellas: [],
      quejas: [],
      correlaciones: [],
    });

    render(<App />);

    const main = screen.getByRole('main');
    expect(main).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /Oportunidades/i })).toBeInTheDocument();
    });

    const desktopNav = screen.getByRole('navigation', { name: /Navegación principal/i });
    fireEvent.click(within(desktopNav).getByRole('button', { name: /Datos EDA/i }));

    expect(
      await screen.findByRole('heading', { level: 1, name: /Datos EDA/i })
    ).toBeInTheDocument();
  });
});
