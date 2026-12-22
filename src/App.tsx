
import { AppShell } from './components/Layout/AppShell';

import { CatalogoProvider } from './state/CatalogoContext';
import { SeleccionProvider } from './state/SeleccionContext';
import { ComerciosProvider } from './state/ComerciosContext';
import { POIProvider } from './state/POIContext';
import { AlquileresProvider } from './state/AlquileresContext';
import { VolumetriaProvider } from './state/VolumetriaContext';
export default function App() {
  return (
<CatalogoProvider>
  <SeleccionProvider>
    <ComerciosProvider>
      <POIProvider>
        <AlquileresProvider>
          <VolumetriaProvider>
            <AppShell />
          </VolumetriaProvider>
        </AlquileresProvider>
      </POIProvider>
    </ComerciosProvider>
  </SeleccionProvider>
</CatalogoProvider>
  );
}
