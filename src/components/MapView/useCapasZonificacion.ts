import { useEffect, useMemo } from 'react';
import type {
  Map as MLMap,
  GeoJSONSource,
  MapLayerMouseEvent,
} from 'maplibre-gl';
import { bbox, booleanPointInPolygon, point } from '@turf/turf';
import type { Feature, FeatureCollection } from 'geojson';

import { useCatalogo } from '../../state/CatalogoContext';
import { useSeleccion } from '../../state/SeleccionContext';
import { useComercios } from '../../state/ComerciosContext';
import { useReducedMotion } from '../../hooks/useReducedMotion';

const ZONAS = 'zonificacion-zonas';
const PARCELAS = 'zonificacion-parcelas';
const SELECCION = 'zonificacion-seleccion';

const VACIO: FeatureCollection = {
  type: 'FeatureCollection',
  features: [],
};

function encuadrar(
  map: MLMap,
  data: Feature | FeatureCollection,
  padding: number,
  maxZoom: number,
  duration: number,
) {
  const [oeste, sur, este, norte] = bbox(data);
  if (![oeste, sur, este, norte].every(Number.isFinite)) return;
  map.fitBounds([[oeste, sur], [este, norte]], {
    padding,
    maxZoom,
    duration,
  });
}

export function useCapasZonificacion(map: MLMap | null) {
  const { usos, zonas } = useCatalogo();
  const {
    subrubroKey,
    zonaParcelasCargada,
    parcelas,
    parcela,
    cargandoParcelas,
    buscarPorCoordenadas,
    seleccionarSubrubro,
    seleccionarZona,
    seleccionarParcela,
  } = useSeleccion();

  const {
    usoCompetenciaKey,
    analisisCompetenciaActivo,
    mostrarEnMapa,
  } = useComercios();

  // Solo en modo competencia directa: ocultar visualmente (no borrar)
  // zonas y parcelario general. Mantener la parcela elegida en naranja.
  const ocultarGenerales = Boolean(parcela && analisisCompetenciaActivo && mostrarEnMapa);
  const reducedMotion = useReducedMotion();
  const duracion = reducedMotion ? 0 : 600;

  // La clave de competencia solo cambia las zonas visibles; no borra la parcela.
  const claveUsoMapa = parcela ? usoCompetenciaKey : subrubroKey;

  const zonasVisibles = useMemo(() => {
    if (zonas.status !== 'ready') return [];
    const todas = Array.from(zonas.data.porId.values());
    if (!claveUsoMapa) return todas;
    if (usos.status !== 'ready') return [];
    const nombres = usos.data.subrubroAZonas.get(claveUsoMapa);
    return todas.filter((feature) =>
      nombres?.has(feature.properties.nombre_zon)
    );
  }, [zonas, usos, claveUsoMapa]);

  // Crear las fuentes y las capas una sola vez por mapa.
  useEffect(() => {
    if (!map) return;

    for (const id of [ZONAS, PARCELAS, SELECCION]) {
      if (!map.getSource(id)) {
        map.addSource(id, { type: 'geojson', data: VACIO });
      }
    }

    map.addLayer({
      id: 'zonas-fill',
      type: 'fill',
      source: ZONAS,
      paint: {
        'fill-color': '#2563eb',
        'fill-opacity': 0.05,
      },
    });
    map.addLayer({
      id: 'zonas-line',
      type: 'line',
      source: ZONAS,
      paint: {
        'line-color': '#64748b',
        'line-width': 1.2,
        'line-opacity': 0.40,
      },
    });
    map.addLayer({
      id: 'parcelas-fill',
      type: 'fill',
      source: PARCELAS,
      paint: {
        'fill-color': '#64748b',
        'fill-opacity': 0.16,
      },
    });
    map.addLayer({
      id: 'parcelas-line',
      type: 'line',
      source: PARCELAS,
      paint: {
        'line-color': '#475569',
        'line-width': 1,
        'line-opacity': 0.75,
      },
    });
    map.addLayer({
      id: 'parcela-seleccion-fill',
      type: 'fill',
      source: SELECCION,
      paint: {
        'fill-color': '#ea580c',
        'fill-opacity': 0.38,
      },
    });
    map.addLayer({
      id: 'parcela-seleccion-line',
      type: 'line',
      source: SELECCION,
      paint: {
        'line-color': '#c2410c',
        'line-width': 3,
        'line-opacity': 1,
      },
    });

    return () => {
      for (const id of [
        'parcela-seleccion-line',
        'parcela-seleccion-fill',
        'parcelas-line',
        'parcelas-fill',
        'zonas-line',
        'zonas-fill',
      ]) {
        if (map.getLayer(id)) map.removeLayer(id);
      }
      for (const id of [SELECCION, PARCELAS, ZONAS]) {
        if (map.getSource(id)) map.removeSource(id);
      }
    };
  }, [map]);

  // Visibilidad separada de las geometrías: vuelven al desactivar el análisis.
  useEffect(() => {
    if (!map) return;
    for (const id of ['zonas-fill', 'zonas-line', 'parcelas-fill', 'parcelas-line']) {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, 'visibility', ocultarGenerales ? 'none' : 'visible');
      }
    }
  }, [map, ocultarGenerales]);

  // Actualizar colores y geometrías sin mover el mapa al cambiar la competencia.
  useEffect(() => {
    if (!map) return;
    const source = map.getSource(ZONAS) as GeoJSONSource | undefined;
    source?.setData({ type: 'FeatureCollection', features: zonasVisibles });

    if (map.getLayer('zonas-fill')) {
      map.setPaintProperty('zonas-fill', 'fill-color', '#2563eb');
      map.setPaintProperty('zonas-fill', 'fill-opacity', claveUsoMapa ? 0.30 : 0.05);
    }
    if (map.getLayer('zonas-line')) {
      map.setPaintProperty('zonas-line', 'line-color', claveUsoMapa ? '#1d4ed8' : '#64748b');
      map.setPaintProperty('zonas-line', 'line-width', claveUsoMapa ? 2.5 : 1.2);
      map.setPaintProperty('zonas-line', 'line-opacity', claveUsoMapa ? 0.95 : 0.40);
    }
  }, [map, zonasVisibles, claveUsoMapa]);

  // Encuadrar únicamente al realizar una búsqueda global por uso.
  useEffect(() => {
    if (!map || !subrubroKey || zonas.status !== 'ready' || usos.status !== 'ready') return;
    const nombres = usos.data.subrubroAZonas.get(subrubroKey);
    const compatibles = Array.from(zonas.data.porId.values()).filter(
      (feature) => nombres?.has(feature.properties.nombre_zon)
    );
    if (compatibles.length) {
      encuadrar(map, { type: 'FeatureCollection', features: compatibles }, 60, 15, duracion);
    }
  }, [map, subrubroKey, zonas, usos, duracion]);

  // Mantener todos los polígonos cargados al seleccionar uno de ellos.
  useEffect(() => {
    if (!map) return;
    const source = map.getSource(PARCELAS) as GeoJSONSource | undefined;
    source?.setData({ type: 'FeatureCollection', features: parcelas });
  }, [map, parcelas]);

  useEffect(() => {
    if (!map || !parcelas.length || (!zonaParcelasCargada && parcelas.length === 1)) return;
    encuadrar(map, { type: 'FeatureCollection', features: parcelas }, 60, 17, duracion);
  }, [map, parcelas, zonaParcelasCargada, duracion]);

  // Dar un estilo diferente a la parcela activa y acercar el mapa.
  useEffect(() => {
    if (!map) return;
    const source = map.getSource(SELECCION) as GeoJSONSource | undefined;
    source?.setData({ type: 'FeatureCollection', features: parcela ? [parcela] : [] });
    if (parcela) encuadrar(map, parcela, 80, 19, duracion);
  }, [map, parcela, duracion]);

  useEffect(() => {
    if (!map) return;

    const onClick = (event: MapLayerMouseEvent) => {
      // Los marcadores comerciales y los POI conservan su prioridad.
      const capasPrioritarias = [
        'vol-basamento',
        'vol-altura',
        'poi-puntos',
        'poi-lineas',
        'poi-poligonos',
        'alquileres-puntos',
        'alquileres-parcelas-fill',
        'comercios-puntos',
        'comercios-competencia-parcelas-fill',
      ].filter((id) => Boolean(map.getLayer(id)));
      if (
        capasPrioritarias.length &&
        map.queryRenderedFeatures(event.point, { layers: capasPrioritarias }).length
      ) return;

      // No duplicar consultas mientras se están cargando las parcelas.
      if (cargandoParcelas) return;

      // 1. Una parcela ya visible tiene prioridad sobre la zona.
      if (!ocultarGenerales && map.getLayer('parcelas-fill')) {
        const features = map.queryRenderedFeatures(event.point, {
          layers: ['parcelas-fill'],
        });
        for (const feature of features) {
          const id = feature.properties?.objectid ?? feature.properties?.OBJECTID;
          if (id === undefined || id === null) continue;
          const original = parcelas.find((p) =>
            String(p.properties.objectid ?? p.properties.OBJECTID) === String(id)
          );
          if (original) {
            seleccionarParcela(original);
            return;
          }
        }
      }

      const { lng, lat } = event.lngLat;

      // Durante la comparación las parcelas generales se ocultan, pero
      // las ya cargadas siguen seleccionables si se desea cambiar el origen.
      if (ocultarGenerales) {
        const ubicacion = point([lng, lat]);
        const otra = parcelas.find((feature) =>
          feature.geometry && booleanPointInPolygon(ubicacion, feature)
        );
        if (otra) {
          if (otra !== parcela) seleccionarParcela(otra);
          return;
        }
      }

      // 2. Con un uso activo, el primer clic en una zona compatible
      // debe cargar sus parcelas, no consultar una sola por coordenadas.
      if (claveUsoMapa) {
        const ubicacion = point([lng, lat]);
        const zona = zonasVisibles.find((feature) =>
          feature.geometry && booleanPointInPolygon(ubicacion, feature)
        );
        if (zona) {
          const nombre = zona.properties.nombre_zon;
          // La zona ya está dibujada: un clic en la calle no borra las parcelas.
          if (zonaParcelasCargada === nombre) return;

          // Si el uso nació como comparación contextual, convertirlo en
          // búsqueda general solo cuando el usuario decide explorar otra zona.
          if (claveUsoMapa !== subrubroKey) {
            seleccionarSubrubro(claveUsoMapa);
          }
          // Sin "cerca": solicitar la zona completa, no solo el radio de 800 m.
          void seleccionarZona(nombre);
          return;
        }
      }

      // 3. Sin uso previo (o fuera de las zonas destacadas), mantener
      // la consulta directa por coordenadas que ya funcionaba.
      void buscarPorCoordenadas(lng, lat);
    };

    map.on('click', onClick);
    return () => {
      map.off('click', onClick);
    };
  }, [
    map,
    parcelas,
    parcela,
    ocultarGenerales,
    cargandoParcelas,
    claveUsoMapa,
    subrubroKey,
    zonasVisibles,
    zonaParcelasCargada,
    seleccionarSubrubro,
    seleccionarZona,
    seleccionarParcela,
    buscarPorCoordenadas,
  ]);
}
