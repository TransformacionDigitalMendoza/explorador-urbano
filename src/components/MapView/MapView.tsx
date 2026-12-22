import { useCallback, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useMapLibre } from './useMapLibre';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { MAP_BOUNDS, MAP_CENTER, MAP_ZOOM, PITCH_3D, PITCH_FLAT } from '../../config/constants';
import styles from './MapView.module.css';
import { useCapasZonificacion } from './useCapasZonificacion';
import { useCapasComercios } from './useCapasComercios';
import { useCapasPOI } from './useCapasPOI';
import { useEdificiosOSM } from './useEdificiosOSM';
import { useCapasAlquileres } from './useCapasAlquileres';
import { useSeleccion } from '../../state/SeleccionContext';
import { useVolumetria } from '../../state/VolumetriaContext';
import { useCapasVolumetria } from './useCapasVolumetria';
import { useSugerenciaIndicadores } from './useSugerenciaIndicadores';

export function MapView() {
  const reducedMotion = useReducedMotion();
  const { containerRef, map, errorMapa } = useMapLibre();
useCapasZonificacion(map);
useCapasComercios(map);
useCapasPOI(map);
  const [is3D, setIs3D] = useState(true);
  const { parcela } = useSeleccion();
  const { escena } = useVolumetria();
  const escenaActual = escena?.parcela === parcela ? escena : null;
  useEdificiosOSM(map, is3D && !escenaActual);
  useCapasAlquileres(map);
  useSugerenciaIndicadores(map, reducedMotion);
  useCapasVolumetria(map, escenaActual, reducedMotion);

  const toggle3D = useCallback(() => {
    if (!map) return;
    const next = !is3D;
    map.easeTo({
      pitch: next ? PITCH_3D : PITCH_FLAT,
      bearing: next ? -15 : 0,
      duration: reducedMotion ? 0 : 700,
    });
    setIs3D(next);
  }, [map, is3D, reducedMotion]);

  const resetView = useCallback(() => {
    if (!map) return;
    map.easeTo({
      center: MAP_CENTER,
      zoom: MAP_ZOOM,
      pitch: is3D ? PITCH_3D : PITCH_FLAT,
      bearing: is3D ? -15 : 0,
      duration: reducedMotion ? 0 : 700,
    });
  }, [map, is3D, reducedMotion]);

  return (
    
    <div className={styles.wrapper}>
      {/* role="application" no se usa: rompe la navegación de lectores de pantalla.
          El mapa es un complemento visual; la información clave estará también en los paneles. */}
      <div
        ref={containerRef}
        className={styles.map}
        role="region"
        aria-label="Mapa interactivo de Mendoza. Usá las flechas para moverte y + o - para el zoom."
        data-bounds={JSON.stringify(MAP_BOUNDS)}
      />

      <div className={styles.toolbar} role="toolbar" aria-label="Controles de vista del mapa">
        <button
          type="button"
          className={styles.btn}
          onClick={toggle3D}
          aria-pressed={escenaActual ? escenaActual.modo === 'volumen' : is3D}
          disabled={!map || Boolean(escenaActual)}
        >
          {escenaActual ? 'Indicadores urbanos' : is3D ? 'Vista 3D activa' : 'Vista plana'}
        </button>
        <button type="button" className={styles.btn} onClick={resetView} disabled={!map || Boolean(escenaActual)}>
          Centrar mapa
        </button>
      </div>

      {!map && (
        <div className={styles.loading} role={errorMapa ? 'alert' : 'status'}>
          {errorMapa ? (
            <div className={styles.errorMapa}>
              <strong>No se pudo mostrar el mapa</strong>
              <p>{errorMapa}</p>
              <button type="button" className={styles.btn} onClick={() => window.location.reload()}>
                Recargar página
              </button>
            </div>
          ) : 'Cargando mapa…'}
        </div>
      )}
    </div>
    
  );
}
