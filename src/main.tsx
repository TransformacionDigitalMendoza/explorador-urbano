
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { setWorkerUrl } from 'maplibre-gl';
// Preservar el worker ESM original: volver a empaquetarlo rompe el procesamiento de teselas en producción.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

import App from './App';
import './styles/global.css';

setWorkerUrl(workerUrl);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
