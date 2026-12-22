import { useEffect, useMemo, useRef, useState } from 'react';
import { bbox } from '@turf/turf';
import type { Feature, Polygon } from 'geojson';
import { fetchParcelasEnBBox } from '../../api/zonas';
import {
  fetchReferenciasCompetencia,
  SIN_REFERENCIAS,
  type ReferenciasCompetencia,
} from '../../api/referenciasCompetencia';
import type { Comercio } from '../../utils/comercios';
import type { ParcelaFeature } from '../../api/types';

type Limites = [number, number, number, number];
type Estado = 'idle' | 'loading' | 'ready' | 'error';

interface Resultado {
  clave: string;
  parcelas: ParcelaFeature[];
  referencias: ReferenciasCompetencia;
  estado: 'ready' | 'error';
}

const SIN_PARCELAS: ParcelaFeature[] = [];
const MAX_CACHE = 4;
// Margen solo para obtener parcelas detrás de la línea de calle.
// No cambia el buffer de búsqueda ni los comercios seleccionados.
const MARGEN_METROS = 120;

export function ampliarEnvolvente(rectangulo: Limites): Limites {
  const [w, s, e, n] = rectangulo;
  const latitud = (s + n) / 2 * Math.PI / 180;
  const dy = MARGEN_METROS / 111_320;
  const dx = dy / Math.max(0.01, Math.cos(latitud));
  return [w - dx, s - dy, e + dx, n + dy];
}

/** Consulta únicamente para dibujar competencia; no modifica SeleccionContext. */
export function useParcelasCompetencia(
  buffer: Feature<Polygon> | null,
  habilitado: boolean,
  comercios: readonly Comercio[],
) {
  const cacheRef = useRef(new Map<string, Resultado>());
  const cacheGeometrias = useRef(new Map<string, ParcelaFeature[]>());
  const [resultado, setResultado] = useState<Resultado | null>(null);

  const limites = useMemo<Limites | null>(() => {
    if (!buffer) return null;
    const rectangulo = bbox(buffer);
    if (rectangulo.length !== 4 || !rectangulo.every(Number.isFinite)) return null;
    return ampliarEnvolvente(rectangulo as Limites);
  }, [buffer]);

  const directos = useMemo(() => comercios.filter((c) => c.esCompetencia), [comercios]);
  const claveDirectos = useMemo(() => JSON.stringify(
    directos.map((c) => [c.id, c.calle, c.numero]).sort((a, b) =>
      String(a[0]).localeCompare(String(b[0])),
    ),
  ), [directos]);
  const claveLimites = limites?.join(',') ?? '';
  const clave = habilitado && limites && directos.length
    ? JSON.stringify([claveLimites, claveDirectos])
    : null;

  useEffect(() => {
    if (!clave || !limites) return;

    const cached = cacheRef.current.get(clave);
    if (cached) {
      cacheRef.current.delete(clave);
      cacheRef.current.set(clave, cached);
      setResultado(cached);
      return;
    }

    setResultado((prev) => prev?.clave === clave ? null : prev);
    const controller = new AbortController();
    const req = { signal: controller.signal };
    const timer = window.setTimeout(async () => {
      try {
        const existentes = cacheGeometrias.current.get(claveLimites);
        const [geometrias, referencias] = await Promise.all([
          existentes ? Promise.resolve(existentes) : fetchParcelasEnBBox(limites, req),
          fetchReferenciasCompetencia(directos, req),
        ]);
        if (controller.signal.aborted) return;

        const zonas = cacheGeometrias.current;
        zonas.delete(claveLimites);
        zonas.set(claveLimites, geometrias);
        while (zonas.size > MAX_CACHE) {
          const primero = zonas.keys().next().value;
          if (primero === undefined) break;
          zonas.delete(primero);
        }

        const nuevo: Resultado = {
          clave, parcelas: geometrias, referencias, estado: 'ready',
        };

        // No cachear referencias parciales si algún servicio falló.
        if (referencias.completo) {
          const cache = cacheRef.current;
          cache.set(clave, nuevo);
          while (cache.size > MAX_CACHE) {
            const primero = cache.keys().next().value;
            if (primero === undefined) break;
            cache.delete(primero);
          }
        }
        setResultado(nuevo);
        console.info('[Competencia] Parcelas y referencias', {
          parcelas: geometrias.length,
          comerciosConPadron: referencias.porComercio.size,
          domiciliosEncontrados: referencias.porDomicilio.size,
          referenciasCompletas: referencias.completo,
        });
      } catch (err) {
        if (controller.signal.aborted) return;
        console.warn('[Competencia] No se pudieron consultar las parcelas.', err);
        controller.abort();
        setResultado({ clave, parcelas: SIN_PARCELAS, referencias: SIN_REFERENCIAS, estado: 'error' });
      }
    }, 200);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [clave, claveLimites, limites, directos]);

  const actual = clave && resultado?.clave === clave ? resultado : null;
  const estado: Estado = !clave ? 'idle' : actual?.estado ?? 'loading';

  return {
    parcelas: actual?.parcelas ?? SIN_PARCELAS,
    referencias: actual?.referencias ?? SIN_REFERENCIAS,
    estado,
  };
}
