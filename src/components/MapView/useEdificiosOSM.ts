
import { useEffect } from 'react';

import type {
  Map as MLMap,
} from 'maplibre-gl';

const SOURCE = 'osm-edificios-source';
const LAYER = 'osm-edificios-3d';

const VECTOR_URL =
  'https://tiles.openfreemap.org/planet';

// Configuración visual.

const ZOOM_MINIMO = 15;
const ALTURA_DEFAULT = 6;

export function useEdificiosOSM(
  map: MLMap | null,
  activo: boolean,
) {

  // ======================================
  // INICIALIZAR EDIFICIOS 3D
  // ======================================

  useEffect(() => {

    if (!map) return;

    if (!map.getSource(SOURCE)) {

      map.addSource(SOURCE, {
        type: 'vector',
        url: VECTOR_URL,
      });

    }

    if (!map.getLayer(LAYER)) {

      // Mantener las etiquetas y las capas
      // temáticas por encima de los edificios.

      const primeraEtiqueta =
        map.getStyle().layers?.find(
          (layer) =>
            layer.type === 'symbol' &&
            layer.layout?.['text-field'],
        )?.id;

      map.addLayer(
        {

          id: LAYER,

          type: 'fill-extrusion',

          source: SOURCE,

          'source-layer': 'building',

          minzoom: ZOOM_MINIMO,

          filter: [
            '!=',
            ['get', 'hide_3d'],
            true,
          ],

          layout: {
            visibility: 'none',
          },

          paint: {

            // Paleta monocromática.

            'fill-extrusion-color': [
              'interpolate',
              ['linear'],

              [
                'to-number',
                ['get', 'render_height'],
                ALTURA_DEFAULT,
              ],

              0, '#e2e4e7',
              6, '#d1d5db',
              15, '#bcc2ca',
              30, '#a3aab4',
              60, '#8b95a1',
            ],

            // Altura de los edificios.

            'fill-extrusion-height': [
              'interpolate',
              ['linear'],
              ['zoom'],

              ZOOM_MINIMO,
              0,

              ZOOM_MINIMO + 1,
              [
                'max',
                3,
                [
                  'to-number',
                  ['get', 'render_height'],
                  ALTURA_DEFAULT,
                ],
              ],
            ],

            // Altura de la base.

            'fill-extrusion-base': [
              'interpolate',
              ['linear'],
              ['zoom'],

              ZOOM_MINIMO,
              0,

              ZOOM_MINIMO + 1,
              [
                'to-number',
                ['get', 'render_min_height'],
                0,
              ],
            ],

            'fill-extrusion-opacity': 0.85,

            'fill-extrusion-vertical-gradient':
              true,

          },

        },

        primeraEtiqueta,

      );

    }

    // ======================================
    // LIMPIEZA
    // ======================================

    return () => {

      if (map.getLayer(LAYER)) {
        map.removeLayer(LAYER);
      }

      if (map.getSource(SOURCE)) {
        map.removeSource(SOURCE);
      }

    };

  }, [map]);

  // ======================================
  // ACTIVAR Y DESACTIVAR EDIFICIOS
  // ======================================

  useEffect(() => {

    if (!map || !map.getLayer(LAYER)) {
      return;
    }

    map.setLayoutProperty(
      LAYER,
      'visibility',
      activo ? 'visible' : 'none',
    );

  }, [map, activo]);

}
