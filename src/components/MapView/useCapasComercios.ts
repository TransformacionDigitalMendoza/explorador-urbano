import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  Popup,
  type Map as MLMap,
  type GeoJSONSource,
  type MapLayerMouseEvent,
} from 'maplibre-gl';
import { bbox } from '@turf/turf';
import type { FeatureCollection } from 'geojson';

import { useComercios } from '../../state/ComerciosContext';
import { formatearAntiguedad, type Comercio } from '../../utils/comercios';
import {
  agruparComerciosEnParcelas,
  padronParcela,
  parcelasComercios,
  puntosComercios,
  type Coordenadas,
  type GrupoComercioMapa,
} from '../../utils/competenciaParcelas';
import { useParcelasCompetencia } from './useParcelasCompetencia';

const BUFFER_SOURCE = 'comercios-buffer';
const PUNTOS_SOURCE = 'comercios-source';
const PARCELAS_SOURCE = 'comercios-competencia-parcelas';
const PARCELAS_FILL = 'comercios-competencia-parcelas-fill';
const PARCELAS_LINE = 'comercios-competencia-parcelas-line';
const PUNTOS_LAYER = 'comercios-puntos';

const VACIO: FeatureCollection = { type: 'FeatureCollection', features: [] };

function crearContenidoPopup(
  comercios: Comercio[],
  grupo: GrupoComercioMapa | undefined,
  estadoParcelas: 'idle' | 'loading' | 'ready' | 'error',
): HTMLElement {
  const contenedor = document.createElement('div');
  contenedor.style.maxHeight = '260px';
  contenedor.style.overflowY = 'auto';
  contenedor.style.padding = '6px';
  contenedor.style.minWidth = '180px';
  contenedor.style.color = '#0f172a';

  if (comercios.length > 1) {
    const titulo = document.createElement('strong');
    titulo.textContent = grupo?.parcela
      ? `${comercios.length} comercios en esta parcela`
      : `${comercios.length} comercios en esta ubicación`;
    contenedor.appendChild(titulo);
  }

  if (grupo?.tieneCompetencia) {
    const ubicacion = document.createElement('div');
    ubicacion.style.fontSize = '11px';
    ubicacion.style.padding = '6px 0';
    ubicacion.style.color = grupo.parcela ? '#15803d' : '#64748b';

    if (grupo.parcela) {
      const padron = padronParcela(grupo.parcela);
      const etiquetas = [...grupo.metodos].map((metodo) =>
        metodo === 'padron' ? 'Padrón asociado' :
        metodo === 'domicilio' ? 'Coincidencia por domicilio' :
        'Coincidencia espacial',
      );
      ubicacion.textContent = [
        etiquetas.join(' / '),
        padron ? `Padrón ${padron}` : '',
      ].filter(Boolean).join(' · ');
    } else {
      ubicacion.textContent = estadoParcelas === 'loading'
        ? 'Buscando la parcela correspondiente...'
        : estadoParcelas === 'error'
          ? 'No se pudo consultar la parcela · ubicación original'
          : 'Parcela no confirmada · ubicación original';
    }
    contenedor.appendChild(ubicacion);
  }

  for (const comercio of comercios) {
    const tarjeta = document.createElement('div');
    tarjeta.style.padding = '10px 0';
    tarjeta.style.borderBottom = '1px solid #e2e8f0';

    const nombre = document.createElement('strong');
    nombre.textContent = comercio.nombre;
    nombre.style.color = comercio.esCompetencia ? '#15803d' : '#334155';
    tarjeta.appendChild(nombre);

    const direccion = document.createElement('div');
    direccion.textContent = `${comercio.calle} ${comercio.numero}`;
    tarjeta.appendChild(direccion);

    const antiguedad = document.createElement('div');
    antiguedad.textContent = `Antigüedad: ${formatearAntiguedad(comercio.conteoDias)}`;
    antiguedad.style.color = '#64748b';
    antiguedad.style.fontSize = '11px';
    tarjeta.appendChild(antiguedad);

    if (comercio.esCompetencia) {
      const competencia = document.createElement('div');
      competencia.textContent = '★ Competencia directa';
      competencia.style.color = '#15803d';
      tarjeta.appendChild(competencia);
    }

    for (const actividad of comercio.actividades) {
      const texto = document.createElement('div');
      texto.textContent = `• ${actividad}`;
      texto.style.fontSize = '11px';
      tarjeta.appendChild(texto);
    }
    contenedor.appendChild(tarjeta);
  }
  return contenedor;
}

export function useCapasComercios(map: MLMap | null) {
  const {
    buffer,
    comercios,
    comerciosTotales,
    estado,
    mostrarEnMapa,
    comercioEnfocado,
    analisisCompetenciaActivo,
  } = useComercios();

  // Usar todos los resultados para decidir si consultar la zona, pero
  // usar exclusivamente los comercios filtrados para renderizar.
  const hayCompetencia = comerciosTotales.some((comercio) => comercio.esCompetencia);
  const { parcelas, referencias, estado: estadoParcelas } = useParcelasCompetencia(
    buffer,
    mostrarEnMapa && estado === 'ready' && analisisCompetenciaActivo && hayCompetencia,
    comerciosTotales,
  );

  // Esta agrupación vive solo en el mapa: no altera las ubicaciones reales.
  const gruposMapa = useMemo(
    () => mostrarEnMapa && estado === 'ready' ? agruparComerciosEnParcelas(comercios, parcelas, referencias) : [],
    [mostrarEnMapa, estado, comercios, parcelas, referencias],
  );

  const gruposPorId = useMemo(
    () => new Map(gruposMapa.map((grupo) => [grupo.id, grupo])),
    [gruposMapa],
  );
  const puntos = useMemo(() => puntosComercios(gruposMapa), [gruposMapa]);
  const poligonos = useMemo(() => parcelasComercios(gruposMapa), [gruposMapa]);

  useEffect(() => {
    if (!mostrarEnMapa || !analisisCompetenciaActivo || estadoParcelas !== 'ready') return;
    const directos = gruposMapa.filter((g) => g.tieneCompetencia);
    console.info('[Competencia] Resultado visual', {
      competidoresVisibles: directos.reduce((n, g) => n + g.comercios.length, 0),
      parcelasResaltadas: poligonos.features.length,
      competidoresSinParcela: directos
        .filter((g) => !g.parcela)
        .reduce((n, g) => n + g.comercios.length, 0),
    });
  }, [mostrarEnMapa, analisisCompetenciaActivo, estadoParcelas, gruposMapa, poligonos]);


  const popupRef = useRef<Popup | null>(null);

  const cerrarPopup = useCallback(() => {
    popupRef.current?.remove();
    popupRef.current = null;
  }, []);

  const mostrarPopup = useCallback((
    mapa: MLMap,
    coords: Coordenadas,
    lista: Comercio[],
    grupo?: GrupoComercioMapa,
  ) => {
    cerrarPopup();
    popupRef.current = new Popup({
      closeOnClick: true,
      maxWidth: '320px',
      offset: 12,
    })
      .setLngLat(coords)
      .setDOMContent(crearContenidoPopup(lista, grupo, estadoParcelas))
      .addTo(mapa);
  }, [cerrarPopup, estadoParcelas]);

  // Crear fuentes y capas una vez por instancia.
  useEffect(() => {
    if (!map) return;

    map.addSource(BUFFER_SOURCE, { type: 'geojson', data: VACIO });
    // El buffer pasa a un estilo neutro para reservar el verde a la competencia.
    const antesParcelas = map.getLayer('parcelas-fill') ? 'parcelas-fill' : undefined;
    map.addLayer({
      id: 'comercios-buffer-fill',
      type: 'fill',
      source: BUFFER_SOURCE,
      paint: {
        'fill-color': '#64748b',
        'fill-opacity': 0.08,
      },
    }, antesParcelas);
    map.addLayer({
      id: 'comercios-buffer-line',
      type: 'line',
      source: BUFFER_SOURCE,
      paint: {
        'line-color': '#64748b',
        'line-width': 1.8,
        'line-opacity': 0.75,
        'line-dasharray': [3, 2],
      },
    }, antesParcelas);

    map.addSource(PARCELAS_SOURCE, { type: 'geojson', data: VACIO });

    // Las parcelas verdes se sitúan sobre las parcelas generales, pero por
    // debajo de la selección naranja para que se mantenga bien diferenciada.
    const antesSeleccion = map.getLayer('parcela-seleccion-fill')
      ? 'parcela-seleccion-fill'
      : undefined;
    map.addLayer({
      id: PARCELAS_FILL,
      type: 'fill',
      source: PARCELAS_SOURCE,
      paint: {
        'fill-color': '#22c55e',
        'fill-opacity': 0.55,
      },
    }, antesSeleccion);
    map.addLayer({
      id: PARCELAS_LINE,
      type: 'line',
      source: PARCELAS_SOURCE,
      paint: {
        'line-color': '#15803d',
        'line-width': 3,
        'line-opacity': 0.95,
      },
    }, antesSeleccion);

    map.addSource(PUNTOS_SOURCE, { type: 'geojson', data: VACIO });
    map.addLayer({
      id: PUNTOS_LAYER,
      type: 'circle',
      source: PUNTOS_SOURCE,
      layout: {
        'circle-sort-key': ['get', 'orden'],
      },
      paint: {
        'circle-color': ['get', 'color'],
        'circle-radius': ['get', 'radio'],
        'circle-stroke-color': ['get', 'borde'],
        'circle-stroke-width': ['get', 'grosorBorde'],
        'circle-opacity': 0.95,
        'circle-pitch-alignment': 'viewport',
      },
    });

    return () => {
      cerrarPopup();
      for (const id of [
        PUNTOS_LAYER,
        PARCELAS_LINE,
        PARCELAS_FILL,
        'comercios-buffer-line',
        'comercios-buffer-fill',
      ]) {
        if (map.getLayer(id)) map.removeLayer(id);
      }
      for (const id of [PUNTOS_SOURCE, PARCELAS_SOURCE, BUFFER_SOURCE]) {
        if (map.getSource(id)) map.removeSource(id);
      }
    };
  }, [map, cerrarPopup]);

  // Buffer: se conserva el encuadre anterior; el nuevo procesamiento
  // de parcelas no modifica la cámara.
  useEffect(() => {
    if (!map) return;
    const source = map.getSource(BUFFER_SOURCE) as GeoJSONSource | undefined;
    source?.setData(mostrarEnMapa && buffer ? buffer : VACIO);

    if (mostrarEnMapa && buffer) {
      const [oeste, sur, este, norte] = bbox(buffer);
      if (![oeste, sur, este, norte].every(Number.isFinite)) return;
      map.fitBounds([[oeste, sur], [este, norte]], {
        padding: 60,
        maxZoom: 17,
        duration: 500,
      });
    }
  }, [map, buffer, mostrarEnMapa]);

  // Actualizar juntos los puntos y las parcelas correspondientes.
  useEffect(() => {
    if (!map) return;
    const sourcePuntos = map.getSource(PUNTOS_SOURCE) as GeoJSONSource | undefined;
    const sourceParcelas = map.getSource(PARCELAS_SOURCE) as GeoJSONSource | undefined;
    sourcePuntos?.setData(puntos);
    sourceParcelas?.setData(poligonos);
  }, [map, puntos, poligonos]);

  // Clic en marcador o parcela verde: abrir sus negocios, sin seleccionar
  // una nueva parcela de análisis. El marcador y los POI tienen prioridad.
  useEffect(() => {
    if (!map || !mostrarEnMapa) {
      cerrarPopup();
      return;
    }

    const onClickPunto = (event: MapLayerMouseEvent) => {
      const id = event.features?.[0]?.properties?.id;
      const grupo = gruposPorId.get(String(id));
      if (!grupo) return;
      mostrarPopup(map, grupo.coordenadas, grupo.comercios, grupo);
    };

    const onClickParcela = (event: MapLayerMouseEvent) => {
      const prioritarias = [
        PUNTOS_LAYER, 'poi-puntos', 'poi-lineas', 'poi-poligonos',
      ].filter((id) => Boolean(map.getLayer(id)));
      if (prioritarias.length &&
          map.queryRenderedFeatures(event.point, { layers: prioritarias }).length) return;
      const id = event.features?.[0]?.properties?.id;
      const grupo = gruposPorId.get(String(id));
      if (!grupo) return;
      mostrarPopup(map, grupo.coordenadas, grupo.comercios, grupo);
    };

    const onEnter = () => { map.getCanvas().style.cursor = 'pointer'; };
    const onLeave = () => { map.getCanvas().style.cursor = ''; };

    map.on('click', PUNTOS_LAYER, onClickPunto);
    map.on('click', PARCELAS_FILL, onClickParcela);
    for (const id of [PUNTOS_LAYER, PARCELAS_FILL]) {
      map.on('mouseenter', id, onEnter);
      map.on('mouseleave', id, onLeave);
    }

    return () => {
      cerrarPopup();
      map.off('click', PUNTOS_LAYER, onClickPunto);
      map.off('click', PARCELAS_FILL, onClickParcela);
      for (const id of [PUNTOS_LAYER, PARCELAS_FILL]) {
        map.off('mouseenter', id, onEnter);
        map.off('mouseleave', id, onLeave);
      }
      map.getCanvas().style.cursor = '';
    };
  }, [map, gruposPorId, mostrarEnMapa, mostrarPopup, cerrarPopup]);

  // Enfocar desde listado en la posición visible del marcador agrupado,
  // sin reemplazar las coordenadas originales almacenadas en Comercio.
  const grupoEnfocado = comercioEnfocado
    ? gruposMapa.find((grupo) => grupo.comercios.some((c) => c.id === comercioEnfocado.id))
    : undefined;

  useEffect(() => {
    if (!map || !comercioEnfocado || !mostrarEnMapa || !grupoEnfocado) return;

    map.flyTo({
      center: grupoEnfocado.coordenadas,
      zoom: Math.max(map.getZoom(), 18),
      duration: 600,
    });

    mostrarPopup(map, grupoEnfocado.coordenadas, [comercioEnfocado], grupoEnfocado);

    return cerrarPopup;
  }, [map, comercioEnfocado, mostrarEnMapa, grupoEnfocado, mostrarPopup, cerrarPopup]);
}
