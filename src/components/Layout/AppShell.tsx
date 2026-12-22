
import { useCallback, useEffect, useRef, useState } from 'react';

import { MapView } from '../MapView/MapView';
import { Buscadores } from '../Buscadores/Buscadores';

import {
  PanelResultados,
} from '../Resultados/PanelResultados';

import {
  BarraEstadisticas,
} from '../Estadisticas/BarraEstadisticas';

import {
  useSeleccion,
} from '../../state/SeleccionContext';

import {
  usePOI,
} from '../../state/POIContext';

import styles from './AppShell.module.css';
import { Tutorial, mostrarTutorialAlInicio, recordarTutorial } from '../Tutorial/Tutorial';
import tutorialStyles from '../Tutorial/Tutorial.module.css';

export function AppShell() {

  const { resetear } = useSeleccion();
  const { resetearPOI } = usePOI();

  const [versionReset, setVersionReset] =
    useState(0);

  const [tutorialAbierto, setTutorialAbierto] = useState(mostrarTutorialAlInicio);
  const mainRef = useRef<HTMLElement>(null);
  const barraRef = useRef<HTMLDivElement>(null);
  const ayudaRef = useRef<HTMLButtonElement>(null);

  const cerrarTutorial = useCallback(() => {
    recordarTutorial();
    setTutorialAbierto(false);
    requestAnimationFrame(() => ayudaRef.current?.focus({ preventScroll: true }));
  }, []);

  useEffect(() => {
    const main = mainRef.current;
    const barra = barraRef.current;
    if (!main || !barra) return;
    const ajustar = () => {
      const top = barra.getBoundingClientRect().bottom - main.getBoundingClientRect().top + 10;
      main.style.setProperty('--guia-controles-top', Math.max(12, top) + 'px');
    };
    const observer = new ResizeObserver(ajustar);
    observer.observe(barra);
    window.addEventListener('resize', ajustar);
    ajustar();
    return () => { observer.disconnect(); window.removeEventListener('resize', ajustar); };
  }, []);

  function handleResetear() {

    resetear();
    resetearPOI();

    setVersionReset(
      (version) => version + 1,
    );

  }

  return (

    <div className={styles.app} data-guia-app>

      <a href="#mapa" className="skip-link">
        Saltar al mapa
      </a>

      {/* MAPA PRINCIPAL */}

      <main
        id="mapa"
        className={styles.main + " " + tutorialStyles.mapa}
        ref={mainRef}
        tabIndex={-1}
      >

        <MapView />

        {/* BARRA FLOTANTE SUPERIOR */}

        <div className={styles.topbar} ref={barraRef} data-guia-topbar>

          <header className={styles.marca}>

            <div className={styles.logo}>
              ⌖
            </div>

            <div className={styles.marcaTexto}>

              <h1 className={styles.title}>
                Explorador Urbano
              </h1>

              <p className={styles.subtitle}>
                Ciudad de Mendoza
              </p>

            </div>

            <button
              ref={ayudaRef}
              type="button"
              className={tutorialStyles.ayuda}
              onClick={() => setTutorialAbierto(true)}
              aria-label="Abrir tutorial"
              title="Abrir tutorial"
            >?</button>

          </header>

          <div className={styles.separador} />

          <div className={styles.buscadores}>

            <Buscadores key={versionReset} />

          </div>

        </div>

        {/* ESTADÍSTICAS INFERIORES */}

        <BarraEstadisticas
          key={versionReset}
        />

      </main>

      {/* PANEL DERECHO DE RESULTADOS */}

      <div className={styles.resultados}>

        <PanelResultados
          onResetear={handleResetear}
        />

      </div>

      {tutorialAbierto && <Tutorial onCerrar={cerrarTutorial} />}

    </div>

  );

}
