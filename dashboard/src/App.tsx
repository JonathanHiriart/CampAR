import { Suspense, lazy, useState } from 'react';
import { FichaLoteModal } from './components/FichaLoteModal';
import { Layout, type DashboardTab } from './components/Layout';
import { LoadingSkeleton } from './components/LoadingSkeleton';
import { DataProvider } from './context/DataContext';
import { OportunidadesPage } from './features/oportunidades/OportunidadesPage';

const DatosPage = lazy(() =>
  import('./features/datos/DatosPage').then((mod) => ({ default: mod.DatosPage }))
);

export function App() {
  const [activeTab, setActiveTab] = useState<DashboardTab>('oportunidades');

  return (
    <DataProvider>
      <Layout activeTab={activeTab} onTabChange={setActiveTab}>
        <div key={activeTab} className="animate-view-enter">
          {activeTab === 'oportunidades' ? (
            <OportunidadesPage />
          ) : (
            <Suspense fallback={<LoadingSkeleton message="Cargando módulo Datos EDA…" />}>
              <DatosPage />
            </Suspense>
          )}
        </div>
      </Layout>
      <FichaLoteModal />
    </DataProvider>
  );
}

export default App;
