
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
  type ReactNode,
} from 'react';

import {
  booleanIntersects,
} from '@turf/turf';

import {
  CAPAS_POI,
  type CapaPOI,
} from '../config/capasPOI';

import {
  fetchCapaPOI,
  type POIFeature,
} from '../api/poi';

import { useComercios } from './ComerciosContext';
import { useSeleccion } from './SeleccionContext';

// ======================================
// TIPOS
// ======================================

type EstadoCapa =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'error';

export interface DatosCapaPOI {
  estado: EstadoCapa;
  features: POIFeature[];
  error: string | null;
}

export interface ElementoPOI {
  id: string;
  capa: CapaPOI;
  feature: POIFeature;
}

export interface GrupoPOI {
  capa: CapaPOI;
  elementos: ElementoPOI[];
}

interface POIContextValue {
  capasActivas: Set<string>;

  datosCapas: Record<string, DatosCapaPOI>;

  elementosMapa: ElementoPOI[];
  elementosBuffer: ElementoPOI[];

  grupos: GrupoPOI[];

  total: number;
  cargando: boolean;

  panelActivo: boolean;
  setPanelActivo: (activo: boolean) => void;

  poiSeleccionado: ElementoPOI | null;

  seleccionarPOI: (
    elemento: ElementoPOI | null,
  ) => void;

  alternarCapa: (id: string) => void;
  activarTodas: () => void;
  desactivarTodas: () => void;

  reintentarCapa: (id: string) => void;

  resetearPOI: () => void;
}

const POIContext =
  createContext<POIContextValue | null>(
    null,
  );

export function POIProvider({
  children,
}: {
  children: ReactNode;
}) {

  const { buffer } = useComercios();
  const { parcela } = useSeleccion();

  const [capasActivas, setCapasActivas] =
    useState<Set<string>>(() => new Set());

  const [datosCapas, setDatosCapas] =
    useState<Record<string, DatosCapaPOI>>({});

  const [panelActivo, setPanelActivo] =
    useState(false);

  const [poiSeleccionado, setPOISeleccionado] =
    useState<ElementoPOI | null>(null);

  const cacheRef = useRef(
    new Map<string, POIFeature[]>(),
  );

  const peticionesRef = useRef(
    new Map<string, AbortController>(),
  );

  // ======================================
  // CARGAR CAPA
  // ======================================

  const cargarCapa = useCallback(
    async (capa: CapaPOI) => {

      const id = capa.id;

      const cache = cacheRef.current.get(id);

      if (cache) {

        setDatosCapas((actual) => ({
          ...actual,
          [id]: {
            estado: 'ready',
            features: cache,
            error: null,
          },
        }));

        return;
      }

      // Evitar consultas duplicadas.

      if (peticionesRef.current.has(id)) {
        return;
      }

      const controller = new AbortController();

      peticionesRef.current.set(
        id,
        controller,
      );

      setDatosCapas((actual) => ({
        ...actual,
        [id]: {
          estado: 'loading',
          features: [],
          error: null,
        },
      }));

      try {

        const features = await fetchCapaPOI(
          capa,
          controller.signal,
        );

        if (controller.signal.aborted) {
          return;
        }

        const validas = features.filter(
          (feature) => Boolean(feature.geometry),
        );

        cacheRef.current.set(id, validas);

        setDatosCapas((actual) => ({
          ...actual,
          [id]: {
            estado: 'ready',
            features: validas,
            error: null,
          },
        }));

      } catch (err) {

        if (controller.signal.aborted) {
          return;
        }

        setDatosCapas((actual) => ({
          ...actual,
          [id]: {
            estado: 'error',
            features: [],
            error:
              err instanceof Error
                ? err.message
                : 'Error al cargar la capa.',
          },
        }));

      } finally {

        if (
          peticionesRef.current.get(id) ===
          controller
        ) {
          peticionesRef.current.delete(id);
        }
      }
    },
    [],
  );

  // ======================================
  // CARGAR CAPAS ACTIVADAS
  // ======================================

  useEffect(() => {

    for (const capa of CAPAS_POI) {

      if (
        capasActivas.has(capa.id) &&
        (
          !datosCapas[capa.id] ||
          datosCapas[capa.id].estado === 'idle'
        )
      ) {
        void cargarCapa(capa);
      }

    }

  }, [
    capasActivas,
    datosCapas,
    cargarCapa,
  ]);

  // Cancelar consultas al desmontar el provider.

  useEffect(() => {

    const peticiones = peticionesRef.current;

    return () => {

      for (const controller of peticiones.values()) {
        controller.abort();
      }

      peticiones.clear();
    };

  }, []);

  // ======================================
  // ACTIVAR O DESACTIVAR CAPAS
  // ======================================

  const alternarCapa = useCallback(
    (id: string) => {

      setCapasActivas((actual) => {

        const siguiente = new Set(actual);

        if (siguiente.has(id)) {
          siguiente.delete(id);
        } else {
          siguiente.add(id);
        }

        return siguiente;
      });

    },
    [],
  );

  const activarTodas = useCallback(() => {

    setCapasActivas(
      new Set(
        CAPAS_POI.map((capa) => capa.id),
      ),
    );

  }, []);

  const desactivarTodas = useCallback(() => {

    setCapasActivas(new Set<string>());
    setPOISeleccionado(null);

  }, []);

  const reintentarCapa = useCallback(
    (id: string) => {

      const capa = CAPAS_POI.find(
        (item) => item.id === id,
      );

      if (capa) {
        void cargarCapa(capa);
      }

    },
    [cargarCapa],
  );

  // ======================================
  // ELEMENTOS DE LAS CAPAS ACTIVAS
  // ======================================

  const elementosMapa = useMemo(() => {

    const elementos: ElementoPOI[] = [];

    for (const capa of CAPAS_POI) {

      if (!capasActivas.has(capa.id)) {
        continue;
      }

      const datos = datosCapas[capa.id];

      if (datos?.estado !== 'ready') {
        continue;
      }

      datos.features.forEach(
        (feature, index) => {

          elementos.push({
            id: `${capa.id}-${index}`,
            capa,
            feature,
          });

        },
      );

    }

    return elementos;

  }, [capasActivas, datosCapas]);

  // ======================================
  // ELEMENTOS DENTRO DEL BUFFER
  // ======================================

  const elementosBuffer = useMemo(() => {

    if (!buffer) return [];

    return elementosMapa.filter(
      (elemento) => {

        try {

          return booleanIntersects(
            elemento.feature,
            buffer,
          );

        } catch {
          return false;
        }

      },
    );

  }, [elementosMapa, buffer]);

  // ======================================
  // AGRUPAR RESULTADOS POR CAPA
  // ======================================

  const grupos = useMemo(() => {

    return CAPAS_POI
      .filter(
        (capa) =>
          capasActivas.has(capa.id),
      )
      .map((capa) => ({
        capa,
        elementos: elementosBuffer.filter(
          (elemento) =>
            elemento.capa.id === capa.id,
        ),
      }));

  }, [capasActivas, elementosBuffer]);

  const cargando = Array.from(
    capasActivas,
  ).some(
    (id) =>
      !datosCapas[id] ||
      datosCapas[id].estado === 'loading',
  );

  // ======================================
  // SELECCIÓN INDIVIDUAL
  // ======================================

  const seleccionarPOI = useCallback(
    (elemento: ElementoPOI | null) => {

      setPOISeleccionado((actual) =>
        actual?.id === elemento?.id
          ? null
          : elemento,
      );

    },
    [],
  );

  useEffect(() => {

    setPOISeleccionado(null);

  }, [parcela]);

  useEffect(() => {

    if (
      poiSeleccionado &&
      !capasActivas.has(
        poiSeleccionado.capa.id,
      )
    ) {
      setPOISeleccionado(null);
    }

  }, [capasActivas, poiSeleccionado]);

  // ======================================
  // RESET GENERAL
  // ======================================

  const resetearPOI = useCallback(() => {

    setCapasActivas(new Set<string>());
    setPOISeleccionado(null);
    setPanelActivo(false);

    // Conservamos la caché para no volver
    // a descargar los datos al activar capas.

  }, []);

  return (
    <POIContext.Provider
      value={{
        capasActivas,
        datosCapas,

        elementosMapa,
        elementosBuffer,

        grupos,

        total: elementosBuffer.length,
        cargando,

        panelActivo,
        setPanelActivo,

        poiSeleccionado,
        seleccionarPOI,

        alternarCapa,
        activarTodas,
        desactivarTodas,

        reintentarCapa,

        resetearPOI,
      }}
    >
      {children}
    </POIContext.Provider>
  );
}

export function usePOI() {

  const context = useContext(POIContext);

  if (!context) {

    throw new Error(
      'usePOI requiere POIProvider',
    );

  }

  return context;
}
