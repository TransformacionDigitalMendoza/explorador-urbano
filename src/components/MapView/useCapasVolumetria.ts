import { useEffect } from 'react';
import { Marker, type Map as MLMap } from 'maplibre-gl';
import { bbox } from '@turf/turf';
import type { EscenaVolumetria } from '../../state/VolumetriaContext';
import styles from './VolumetriaMapa.module.css';

const SOURCE = 'volumetria-urbana';
const CAPAS = ['vol-lote', 'vol-fos-max-fill', 'vol-fos-max-line', 'vol-fos-min-fill', 'vol-fos-min-line', 'vol-retiro-line', 'vol-retiro-frontal', 'vol-retiro-lateral', 'vol-retiro-posterior', 'vol-basamento', 'vol-altura'];
const filtro = (tipo: string): ['==', ['get', string], string] => ['==', ['get', 'tipo'], tipo];

function quitar(map: MLMap) {
  for (const id of [...CAPAS].reverse()) {
    if (map.getLayer(id)) map.removeLayer(id);
  }
  if (map.getSource(SOURCE)) map.removeSource(SOURCE);
}

export function useCapasVolumetria(map: MLMap | null, escena: EscenaVolumetria | null, reducedMotion: boolean) {
  const activa = Boolean(escena);
  // Restaurar solamente la orientación anterior: no regresar a una parcela vieja.
  useEffect(() => {
    if (!map || !activa) return;
    const pitch = map.getPitch();
    const bearing = map.getBearing();
    return () => {
      // El mapa puede haberse desmontado junto con la app.
      if (map.getCanvas().isConnected) map.jumpTo({ pitch, bearing });
    };
  }, [map, activa]);

  useEffect(() => {
    if (!map || !escena) return;
    const { modelo, modo, parcela } = escena;
    const planta = modo === 'planta';
    quitar(map);
    map.addSource(SOURCE, { type: 'geojson', data: modelo.datos });

    // Capas independientes de zonificación, competencia y alquileres.
    map.addLayer({ id: 'vol-lote', type: 'line', source: SOURCE,
      filter: filtro('lote'), paint: { 'line-color': '#ea580c', 'line-width': 3 } });
    if (planta) {
      map.addLayer({ id: 'vol-fos-max-fill', type: 'fill', source: SOURCE,
        filter: filtro('fos-max'), paint: { 'fill-color': '#0ea5e9', 'fill-opacity': 0.28 } });
      map.addLayer({ id: 'vol-fos-min-fill', type: 'fill', source: SOURCE,
        filter: filtro('fos-min'), paint: { 'fill-color': '#14b8a6', 'fill-opacity': 0.46 } });
    }
    map.addLayer({ id: 'vol-fos-max-line', type: 'line', source: SOURCE,
      filter: filtro('fos-max'), paint: { 'line-color': '#0284c7', 'line-width': 2 } });
    map.addLayer({ id: 'vol-fos-min-line', type: 'line', source: SOURCE,
      filter: filtro('fos-min'), paint: { 'line-color': '#0f766e', 'line-width': 2.5, 'line-dasharray': [2, 1.5] } });
    if (planta) {
      for (const [tipo, color] of [['frontal', '#9333ea'], ['lateral', '#be185d'], ['posterior', '#b45309']]) {
        map.addLayer({ id: 'vol-retiro-' + tipo, type: 'line', source: SOURCE,
          filter: filtro('retiro-' + tipo), paint: { 'line-color': color, 'line-width': 2.5, 'line-dasharray': [1, 1.5] } });
      }
    } else {
      map.addLayer({ id: 'vol-retiro-line', type: 'line', source: SOURCE,
        filter: filtro('retiros'), paint: { 'line-color': '#9333ea', 'line-width': 2.5, 'line-dasharray': [1, 1.5] } });
    }

    if (!planta) {
      map.addLayer({ id: 'vol-basamento', type: 'fill-extrusion', source: SOURCE,
        filter: filtro('basamento'), paint: {
          'fill-extrusion-color': '#0891b2', 'fill-extrusion-base': ['get', 'base'],
          'fill-extrusion-height': ['get', 'altura'], 'fill-extrusion-opacity': 0.86,
          'fill-extrusion-vertical-gradient': true,
        } });
      map.addLayer({ id: 'vol-altura', type: 'fill-extrusion', source: SOURCE,
        filter: filtro('altura'), paint: {
          'fill-extrusion-color': modelo.alturaSinRetiros ? '#f59e0b' : '#2563eb',
          'fill-extrusion-base': ['get', 'base'], 'fill-extrusion-height': ['get', 'altura'],
          'fill-extrusion-opacity': modelo.alturaSinRetiros ? 0.45 : 0.76,
          'fill-extrusion-vertical-gradient': true,
        } });
    }

    // Rótulo anclado al borde de la parcela, no a una altura ficticia.
    const [w, s, e, n] = bbox(parcela);
    let etiqueta: Marker | null = null;
    if ([w, s, e, n].every(Number.isFinite)) {
      const el = document.createElement('div');
      el.className = styles.etiqueta;
      const titulo = document.createElement('strong');
      titulo.textContent = planta ? 'Ocupación del suelo' : 'Volumen orientativo';
      el.appendChild(titulo);
      function fila(texto: string) {
        const span = document.createElement('span');
        span.textContent = texto;
        el.appendChild(span);
      }
      const fmt = (v: number) => v.toLocaleString('es-AR', { maximumFractionDigits: 2 });
      if (planta) {
        if (modelo.areaMin !== null) fila('FOS mín. ≈ ' + fmt(modelo.areaMin) + ' m²');
        if (modelo.areaMax !== null) fila('FOS máx. ≈ ' + fmt(modelo.areaMax) + ' m²');
        if (modelo.retiroUniforme !== null && modelo.tieneHuellaRetiro) fila('Retiro uniforme: ' + fmt(modelo.retiroUniforme) + ' m');
      } else {
        if (modelo.altura !== null) fila('Altura máx. ' + fmt(modelo.altura) + ' m');
        if (modelo.datos.features.some(p => p.properties.tipo === 'basamento') && modelo.basamento !== null) fila('Basamento ' + fmt(modelo.basamento) + ' m');
        if (modelo.alturaSinRetiros) fila('Sin aplicar retiros');
      }
      etiqueta = new Marker({ element: el, anchor: 'left', offset: [12, 0] })
        .setLngLat([e, (s + n) / 2]).addTo(map);

      // Ajustar zoom incluso para alturas grandes, dejando espacio sobre la huella.
      const alto = map.getContainer().clientHeight;
      const ancho = map.getContainer().clientWidth;
      const maxH = Math.max(modelo.altura ?? 0, modelo.basamento ?? 0, 1);
      const mpp = maxH / Math.max(60, alto * 0.30);
      const zoomAltura = Math.log2(40075016.686 * Math.cos(((n+s)/2) * Math.PI/180) / (512 * mpp));
      const padding = Math.max(25, Math.min(100, Math.floor(Math.min(alto, ancho) * 0.15)));
      map.fitBounds([[w, s], [e, n]], {
        padding, maxZoom: planta ? 19 : Math.min(18.8, Math.max(12, zoomAltura)),
        pitch: planta ? 0 : 55, bearing: planta ? 0 : -25,
        duration: reducedMotion ? 0 : 700,
      });
    }
    return () => {
      etiqueta?.remove();
      if (map.getCanvas().isConnected) quitar(map);
    };
  }, [map, escena, reducedMotion]);
}
