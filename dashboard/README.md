# CampAR — TerraScout AI Dashboard

Dashboard web interactivo **mobile-first** para el análisis de lotes turísticos en las Sierras de Córdoba (Valle de Punilla y Valle de Calamuchita), conectado **en vivo** al Google Sheet público `TerraScout_Dashboard_Live`.

## Secciones principales

1. **Oportunidades (`Oportunidades_ML`)**: vista operativa con mapa interactivo Leaflet, lista sincronizada, KPIs de arbitraje ML, indicador de Doble Validación ("Lista Oro") y enlaces directos a MercadoLibre y Google Maps.
2. **Datos EDA (`Datos`)**: análisis exploratorio completo con filtros globales compartidos (en móvil dentro de un drawer colapsable) y 5 sub-vistas:
   - **Panorama**: 6 KPIs obligatorios (con mediana de precio/m²), mapa de oferta y riesgo, ranking de localidades y embudo de calidad ETL.
   - **Precio y Oportunidad**: dispersión Log-Log (*Efecto Tamaño*), matriz de calor localidad × banda, simulador rápido de inversor y tabla *Top Oportunidades para Visitar Primero*.
   - **Riesgo y Servicios**: distribución de riesgo ambiental por localidad, burbujas pendiente vs. precio con límite en 12°, barras agrupadas de servicios (0%–100%) y cruce Valle × Riesgo.
   - **Demanda y EDA**: matriz de 4 cuadrantes turísticos por localidad, 3 gráficos globales a nivel Sierras de Córdoba desconectados de filtros locales (estrellas, top quejas NLP sanitizadas e infraestructura real) y bloque metodológico calculado en vivo (*skewness* y *Spearman vs. Pearson*).
   - **Ficha de Lote**: inspector individual con comparación de valuación, checklist de infraestructura, variables biofísicas y mini mapa.

## Privacidad y seguridad (Ley 25.326)

- Los parsers en `src/services/sheetsService.ts` aplican una lista blanca estricta de campos: **nunca** se mapean ni renderizan nombres de vendedores o teléfonos.
- Todos los enlaces externos pasan por `SafeLink` (`src/components/SafeLink.tsx`) y `sanitizeExternalUrl`, permitiendo únicamente `https:` / `http:` y forzando `target="_blank" rel="noopener noreferrer"`.

---

## Ejecución en local

Requisitos previos: Node.js 18+ y npm.

```bash
npm install
npm run dev
```

La aplicación queda disponible en:
- Local: `http://localhost:5173`

### Scripts de verificación

```bash
npm run lint    # ESLint sobre TypeScript/TSX
npm test        # Suite de tests unitarios e integración (Vitest)
npm run build   # Compilación TypeScript + bundle de producción Vite
```

---

## Prueba desde el celular en la misma red Wi-Fi

El script `npm run dev` ya expone Vite en todas las interfaces (`vite --host 0.0.0.0 --port 5173`), al igual que `npm run preview` en el puerto `4173`.

1. Levantá el servidor de desarrollo en tu computadora:
   ```bash
   npm run dev
   ```
2. Obtené la IP local de tu computadora en la red Wi-Fi:
   - **Linux**: `hostname -I | awk '{print $1}'` (o `ip addr`)
   - **macOS**: `ipconfig getifaddr en0`
   - **Windows**: `ipconfig` (buscar *Dirección IPv4*)
3. Asegurate de que el firewall permita conexiones entrantes al puerto `5173` y de que el celular esté conectado a la **misma red Wi-Fi**.
4. Abrí en el navegador del celular:
   ```text
   http://<TU_IP_LOCAL>:5173
   ```

---

## Personalización de marca (colores y logo desde Canva)

### 1. Paleta de colores y tipografías (`src/index.css`)

Todos los tokens visuales están centralizados en `:root` dentro de `src/index.css`:

- `--color-brand-primary`: color principal de marca (`#1b4332`)
- `--color-brand-primary-hover`: estado hover del color principal
- `--color-brand-secondary`: color secundario (`#2d6a4f`)
- `--color-brand-accent` y `--color-brand-accent-soft`: acentos y banners destacados
- `--color-surface`, `--color-surface-card`, `--color-surface-muted`, `--color-border`: fondos y bordes
- `--color-ink`, `--color-ink-muted`: colores de texto
- `--color-risk-low`, `--color-risk-medium`, `--color-risk-high`: semáforo de riesgo ambiental
- `--font-display`, `--font-sans`: familias tipográficas (fuentes cargadas en `index.html`)

Solo editá esos valores en `src/index.css` para reflejar el kit de marca exportado desde Canva.

### 2. Logo e identidad en la barra superior (`src/components/Layout.tsx`)

En `src/components/Layout.tsx` (dentro del `<header>`), el bloque del logotipo actualmente renderiza el ícono `Compass` junto a los textos `CampAR` y `TerraScout`. Para usar tu logo exportado desde Canva (por ejemplo `public/logo-campar.svg` o `.png`), reemplazá ese bloque contenedor por una etiqueta `<img src="/logo-campar.svg" alt="CampAR" ... />`.
