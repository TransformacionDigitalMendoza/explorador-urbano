
import { useEffect } from 'react';

import {
  Popup,
  type Map as MLMap,
  type GeoJSONSource,
  type MapLayerMouseEvent,
} from 'maplibre-gl';

import {
  centroid,
  bbox,
} from '@turf/turf';

import type {
  FeatureCollection,
} from 'geojson';

import { usePOI } from '../../state/POIContext';

import {
  type ElementoPOI,
} from '../../state/POIContext';

import {
  obtenerNombrePOI,
  obtenerDireccionPOI,
} from '../../api/poi';

import { useComercios } from '../../state/ComerciosContext';

const SOURCE = 'poi-source';
const BUFFER = 'poi-buffer-source';

const VACIO: FeatureCollection = {
  type: 'FeatureCollection',
  features: [],
};

function crearPopupPOI(
  elemento: ElementoPOI,
): HTMLElement {

  const contenedor =
    document.createElement('div');

  contenedor.style.padding = '6px';
  contenedor.style.minWidth = '180px';
  contenedor.style.color = '#0f172a';

  const categoria =
    document.createElement('div');

  categoria.textContent =
    `${elemento.capa.icono} ${elemento.capa.nombre}`;

  categoria.style.color =
    elemento.capa.color;

  categoria.style.fontWeight = '600';
  categoria.style.fontSize = '12px';

  contenedor.appendChild(categoria);

  const nombre =
    document.createElement('strong');

  nombre.textContent =
    obtenerNombrePOI(elemento.feature);

  nombre.style.display = 'block';
  nombre.style.marginTop = '8px';
  nombre.style.fontSize = '14px';

  contenedor.appendChild(nombre);

  const direccion =
    obtenerDireccionPOI(elemento.feature);

  if (direccion) {

    const texto =
      document.createElement('div');

    texto.textContent = `⌖ ${direccion}`;

    texto.style.fontSize = '12px';
    texto.style.color = '#64748b';
    texto.style.marginTop = '6px';

    contenedor.appendChild(texto);
  }

  return contenedor;
}

export function useCapasPOI(
  map: MLMap | null,
) {

  const {
    elementosMapa,
    panelActivo,
    poiSeleccionado,
    seleccionarPOI,
  } = usePOI();

  const { buffer } = useComercios();

  // ======================================
  // INICIALIZAR FUENTES Y CAPAS
  // ======================================

  useEffect(() => {

    if (!map) return;

    map.addSource(BUFFER, {
      type: 'geojson',
      data: VACIO,
    });

    map.addLayer({
      id: 'poi-buffer-fill',
      type: 'fill',
      source: BUFFER,
      paint: {
        'fill-color': '#22c55e',
        'fill-opacity': 0.12,
      },
    });

    map.addLayer({
      id: 'poi-buffer-line',
      type: 'line',
      source: BUFFER,
      paint: {
        'line-color': '#22c55e',
        'line-width': 2,
        'line-opacity': 0.85,
      },
    });

    map.addSource(SOURCE, {
      type: 'geojson',
      data: VACIO,
    });

    // POLÍGONOS

    map.addLayer({
      id: 'poi-poligonos',
      type: 'fill',
      source: SOURCE,

      filter: [
        '==',
        ['geometry-type'],
        'Polygon',
      ],

      paint: {
        'fill-color': ['get', 'color'],
        'fill-opacity': 0.3,
        'fill-outline-color': ['get', 'color'],
      },
    });

    // LÍNEAS

    map.addLayer({
      id: 'poi-lineas',
      type: 'line',
      source: SOURCE,

      filter: [
        '==',
        ['geometry-type'],
        'LineString',
      ],

      paint: {
        'line-color': ['get', 'color'],
        'line-width': 4,
        'line-opacity': 0.85,
      },
    });

    // PUNTOS

    map.addLayer({
      id: 'poi-puntos',
      type: 'circle',
      source: SOURCE,

      filter: [
        '==',
        ['geometry-type'],
        'Point',
      ],

      paint: {
        'circle-color': ['get', 'color'],
        'circle-radius': 6,
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 2,
        'circle-opacity': 0.95,
        'circle-pitch-alignment': 'viewport',
      },
    });

    // RESALTADO DE PUNTOS

    map.addLayer({
      id: 'poi-seleccion',
      type: 'circle',
      source: SOURCE,

      filter: [
        'all',
        ['==', ['geometry-type'], 'Point'],
        ['==', ['get', 'poiId'], ''],
      ],

      paint: {
        'circle-color': '#facc15',
        'circle-radius': 11,
        'circle-stroke-color': '#f59e0b',
        'circle-stroke-width': 3,
      },
    });

    // RESALTADO DE LÍNEAS Y POLÍGONOS

    map.addLayer({
      id: 'poi-seleccion-linea',
      type: 'line',
      source: SOURCE,

      filter: [
        'all',
        ['!=', ['geometry-type'], 'Point'],
        ['==', ['get', 'poiId'], ''],
      ],

      paint: {
        'line-color': '#facc15',
        'line-width': 6,
      },
    });

    return () => {

      const capas = [
        'poi-seleccion-linea',
        'poi-seleccion',
        'poi-puntos',
        'poi-lineas',
        'poi-poligonos',
        'poi-buffer-line',
        'poi-buffer-fill',
      ];

      for (const id of capas) {

        if (map.getLayer(id)) {
          map.removeLayer(id);
        }

      }

      for (const id of [SOURCE, BUFFER]) {

        if (map.getSource(id)) {
          map.removeSource(id);
        }

      }
    };

  }, [map]);

  // ======================================
  // ACTUALIZAR ELEMENTOS DEL MAPA
  // ======================================

  useEffect(() => {

    if (!map) return;

    const source = map.getSource(
      SOURCE,
    ) as GeoJSONSource | undefined;

    if (!source) return;

    const data: FeatureCollection = {
      type: 'FeatureCollection',

      features: panelActivo
        ? elementosMapa.map((elemento) => ({
            ...elemento.feature,

            properties: {
              poiId: elemento.id,
              color: elemento.capa.color,
              categoria: elemento.capa.nombre,
            },
          }))
        : [],
    };

    source.setData(data);

  }, [
    map,
    elementosMapa,
    panelActivo,
  ]);

  // ======================================
  // MOSTRAR BUFFER DE POI
  // ======================================

  useEffect(() => {

    if (!map) return;

    const source = map.getSource(
      BUFFER,
    ) as GeoJSONSource | undefined;

    source?.setData(
      panelActivo && buffer
        ? buffer
        : VACIO,
    );

    if (panelActivo && buffer) {

      const [oeste, sur, este, norte] =
        bbox(buffer);

      map.fitBounds(
        [
          [oeste, sur],
          [este, norte],
        ],
        {
          padding: 60,
          maxZoom: 17,
          duration: 500,
        },
      );

    }

  }, [map, buffer, panelActivo]);

  // ======================================
  // EVENTOS DEL MAPA
  // ======================================

  useEffect(() => {

    if (!map || !panelActivo) return;

    const capas = [
      'poi-puntos',
      'poi-lineas',
      'poi-poligonos',
    ];

    const onClick = (
      event: MapLayerMouseEvent,
    ) => {

      const features =
        map.queryRenderedFeatures(
          event.point,
          {
            layers: capas,
          },
        );

      const feature = features[0];

      if (!feature) return;

      const elemento = elementosMapa.find(
        (item) =>
          item.id === feature.properties.poiId,
      );

      if (elemento) {
        seleccionarPOI(elemento);
      }
    };

    const onEnter = () => {

      map.getCanvas().style.cursor =
        'pointer';

    };

    const onLeave = () => {

      map.getCanvas().style.cursor = '';

    };

    map.on('click', onClick);

    for (const capa of capas) {

      map.on('mouseenter', capa, onEnter);
      map.on('mouseleave', capa, onLeave);

    }

    return () => {

      map.off('click', onClick);

      for (const capa of capas) {

        map.off('mouseenter', capa, onEnter);
        map.off('mouseleave', capa, onLeave);

      }

      map.getCanvas().style.cursor = '';

    };

  }, [
    map,
    elementosMapa,
    panelActivo,
    seleccionarPOI,
  ]);

  // ======================================
  // SELECCIÓN, RESALTADO Y POPUP
  // ======================================

  useEffect(() => {

    if (!map) return;

    const seleccionado =
      panelActivo
        ? poiSeleccionado
        : null;

    const id =
      seleccionado?.id ?? '';

    if (map.getLayer('poi-seleccion')) {

      map.setFilter(
        'poi-seleccion',
        [
          'all',
          ['==', ['geometry-type'], 'Point'],
          ['==', ['get', 'poiId'], id],
        ],
      );

    }

    if (map.getLayer('poi-seleccion-linea')) {

      map.setFilter(
        'poi-seleccion-linea',
        [
          'all',
          ['!=', ['geometry-type'], 'Point'],
          ['==', ['get', 'poiId'], id],
        ],
      );

    }

    if (!seleccionado) return;

    const feature = seleccionado.feature;

    const coordenadas =
      feature.geometry.type === 'Point'
        ? feature.geometry.coordinates
        : centroid(feature).geometry.coordinates;

    const centro: [number, number] = [
      coordenadas[0],
      coordenadas[1],
    ];

    map.flyTo({
      center: centro,
      zoom: Math.max(map.getZoom(), 18),
      duration: 600,
    });

    const popup = new Popup({
      closeOnClick: false,
      maxWidth: '300px',
      offset: 12,
    })
      .setLngLat(centro)
      .setDOMContent(
        crearPopupPOI(seleccionado),
      )
      .addTo(map);

    const onClose = () => {
      seleccionarPOI(null);
    };

    popup.on('close', onClose);

    return () => {

      popup.off('close', onClose);
      popup.remove();

    };

  }, [
    map,
    poiSeleccionado,
    panelActivo,
    seleccionarPOI,
  ]);
}
