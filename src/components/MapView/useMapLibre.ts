
import { useEffect, useRef, useState } from 'react';

import {
  Map as MLMap,
  NavigationControl,
  ScaleControl,
} from 'maplibre-gl';

import {
  MAP_BOUNDS,
  MAP_CENTER,
  MAP_MAX_ZOOM,
  MAP_MIN_ZOOM,
  MAP_ZOOM,
  PITCH_3D,
} from '../../config/constants';

// ======================================
// MAPA BASE — OPENFREEMAP POSITRON
// ======================================

const BASE_STYLE =
  'https://tiles.openfreemap.org/styles/positron';

// ======================================
// INICIALIZACIÓN DEL MAPA
// ======================================

export function useMapLibre() {

  const containerRef = useRef<HTMLDivElement>(null);

  const [map, setMap] = useState<MLMap | null>(null);
  const [errorMapa, setErrorMapa] = useState<string | null>(null);

  useEffect(() => {

    if (!containerRef.current) return;

    const container = containerRef.current;
    let instance: MLMap;
    setErrorMapa(null);
    try {
      instance = new MLMap({

      container,

      // Mapa vectorial gratuito y minimalista.
      style: BASE_STYLE,

      // Posición inicial.
      center: MAP_CENTER,
      zoom: MAP_ZOOM,

      // Perspectiva y orientación.
      pitch: PITCH_3D,
      bearing: -15,

      // Límites de navegación.
      minZoom: MAP_MIN_ZOOM,
      maxZoom: MAP_MAX_ZOOM,
      maxBounds: MAP_BOUNDS,
      maxPitch: 75,

      // Suavizado de bordes para edificios 3D.
      canvasContextAttributes: {
        antialias: true,
      },

      // Atribución del proveedor.
      attributionControl: {
        compact: true,
      },

    });
    } catch (error) {
      // MapLibre exige WebGL2. Un error de la GPU no debe desmontar React.
      container.replaceChildren();
      console.error('No se pudo inicializar el mapa', error);
      const detalle = error instanceof Error ? error.name + ' ' + error.message : '';
      setErrorMapa(/webgl|gpu/i.test(detalle)
        ? 'El mapa necesita WebGL2. Activá la aceleración por hardware de tu navegador o probá en otro equipo compatible.'
        : 'No se pudo inicializar el mapa. Recargá la página o probá en otro navegador.');
      return;
    }

    // ======================================
    // CONTROLES DE NAVEGACIÓN
    // ======================================

    instance.addControl(
      new NavigationControl({
        visualizePitch: true,
      }),
      'top-right',
    );

    instance.addControl(
      new ScaleControl({
        unit: 'metric',
      }),
      'bottom-left',
    );

    // ======================================
    // ESPERAR LA CARGA DEL MAPA
    // ======================================

    instance.on('load', () => {

      setMap(instance);

    });

    // ======================================
    // LIMPIEZA AL DESMONTAR EL COMPONENTE
    // ======================================

    return () => {

      setMap(null);

      instance.remove();

    };

  }, []);

  return {
    containerRef,
    map,
    errorMapa,
  };
}
