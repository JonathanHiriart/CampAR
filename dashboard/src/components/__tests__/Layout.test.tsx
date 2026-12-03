import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react';
import { DataProvider } from '../../context/DataContext';
import { Layout } from '../Layout';
import * as sheetsService from '../../services/sheetsService';
import type { DatosDataset, OportunidadML } from '../../types/campar';

const sampleLote: OportunidadML = {
  id_registro: 'OP-1',
  fecha_extraccion: '2026-12-01',
  valle_corredor: 'Punilla',
  barrio_localidad: 'Tanti',
  precio_usd: 18000,
  superficie_m2: 600,
  banda_superficie: '400-700m2',
  banda_orden: 2,
  precio_m2_usd: 30,
  score_servicios: 3,
  tiene_agua: true,
  tiene_luz: true,
  tiene_escritura: false,
  tiene_arboleda: true,
  tiene_rio: true,
  tiene_servicios: true,
  pendiente_media_grados: 3.1,
  ndvi_sombra_verano: 0.5,
  distancia_rio_m: 150,
  riesgo_ambiental: 'BAJO',
  riesgo_orden: 1,
  campings_5km: 4,
  distancia_camping_min_km: 1.5,
  nps_proxy_zona: 4.5,
  precio_referencia_zona_m2: 50,
  descuento_vs_mediana_pct: 40,
  es_oportunidad_p1: true,
  segmento_n: 8,
  precio_referencia_segmento_m2: 48,
  descuento_vs_segmento_pct: 37.5,
  es_oportunidad_segmento: true,
  titulo_publicacion: 'Lote en Tanti',
  lat: -31.35,
  lon: -64.58,
  url_publicacion: 'https://example.com/1',
  url_google_maps: 'https://maps.google.com/?q=-31.35,-64.58',
  campings_2km: 1,
  campings_10km: 8,
  places_5km: 10,
  log_reviews_5km: 4.1,
  kw_lago_dique: false,
  kw_barrio_privado: false,
  kw_ruta_asfalto: true,
  kw_construido: false,
  kw_financiacion: false,
  kw_esquina: false,
  kw_vista: true,
  kw_loteo: false,
  kw_gas: false,
  kw_alambrado: false,
  precio_modelo_m2: 49,
  precio_modelo_total_usd: 29400,
  gap_arbitraje_pct: 38.7,
  split_evaluacion: 'OOT',
  es_oportunidad_ml: true,
  flag_revision: 'OK',
  ya_alertada: false,
  es_tienda_oficial: false,
};

const sampleDatos: DatosDataset = {
  lotes: [sampleLote, { ...sampleLote, id_registro: 'LOTE-2' }],
  infraestructura: [],
  estrellas: [],
  quejas: [],
  correlaciones: [],
};

describe('Layout', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders brand header, both section tabs with counts, mobile bottom bar, and reload button', async () => {
    const opSpy = vi
      .spyOn(sheetsService, 'fetchOportunidadesLive')
      .mockResolvedValue([sampleLote]);
    vi.spyOn(sheetsService, 'fetchDatosLive').mockResolvedValue(sampleDatos);

    const onTabChange = vi.fn();

    render(
      <DataProvider>
        <Layout activeTab="oportunidades" onTabChange={onTabChange}>
          <div>Contenido de prueba</div>
        </Layout>
      </DataProvider>
    );

    await waitFor(() => {
      expect(screen.getByLabelText(/CampAR/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/by GalaxIA/i)).toBeInTheDocument();

    const desktopNav = screen.getByRole('navigation', { name: /Navegación principal/i });
    const mobileNav = screen.getByRole('navigation', { name: /Navegación móvil/i });

    expect(within(desktopNav).getByRole('button', { name: /Oportunidades/i })).toHaveTextContent('1');
    expect(within(desktopNav).getByRole('button', { name: /Datos EDA/i })).toHaveTextContent('2');

    const mobileDatosBtn = within(mobileNav).getByRole('button', { name: /Datos EDA/i });
    expect(mobileDatosBtn.className).toContain('min-h-[48px]');
    fireEvent.click(mobileDatosBtn);
    expect(onTabChange).toHaveBeenCalledWith('datos');

    const reloadBtn = screen.getByRole('button', { name: /Actualizar datos/i });
    fireEvent.click(reloadBtn);

    await waitFor(() => {
      expect(opSpy).toHaveBeenCalledTimes(2);
    });
  });
});
