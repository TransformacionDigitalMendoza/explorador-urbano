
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

  useEffect(() => {

    if (!containerRef.current) return;

    const instance = new MLMap({

      container: containerRef.current,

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
  };
}
