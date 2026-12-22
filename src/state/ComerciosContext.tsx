

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  useCallback,
  type ReactNode,
} from 'react';

import {
  centroid,
  circle,
  bbox,
} from '@turf/turf';

import type {
  Feature,
  Polygon,
} from 'geojson';

import {
  fetchComerciosEnBBox,
  type BBox,
} from '../api/comercios';

import type {
  ComercioFeature,
} from '../api/types';

import { useCatalogo } from './CatalogoContext';
import { useSeleccion } from './SeleccionContext';

import {
  procesarComercios,
  agruparPorUbicacion,
  calcularEstadisticas,
  contarActividades,
  filtrarComercios,
  type Comercio,
  type GrupoComercios,
  type ActividadComercial,
} from '../utils/comercios';

// ======================================
// TIPOS E INTERFACES
// ======================================

type Estado =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'error';

interface ComerciosContextValue {
  buffer: Feature<Polygon> | null;

  comerciosTotales: Comercio[];
  comercios: Comercio[];

  actividadesDisponibles: ActividadComercial[];

  grupos: GrupoComercios[];

  estadisticas: ReturnType<
    typeof calcularEstadisticas
  >;

  estado: Estado;
  error: string | null;

  mostrarEnMapa: boolean;
  setMostrarEnMapa: (valor: boolean) => void;

comercioEnfocado: Comercio | null;
enfocarComercio: (comercio: Comercio) => void;
  filtrosActivos: Set<string>;

  aplicarFiltros: (keys: string[]) => void;
  limpiarFiltros: () => void;
  alternarFiltro: (key: string) => void;

  refrescar: () => void;
  usoCompetenciaKey: string | null;

usoCompetenciaNombre: string | null;

analisisCompetenciaActivo: boolean;

usosDisponiblesCompetencia: {
  key: string;
  nombre: string;
  condicion: string | null;
}[];

seleccionarUsoCompetencia: (
  key: string | null
) => void;
}

// ======================================
// CONTEXTO
// ======================================

const ComerciosContext =
  createContext<ComerciosContextValue | null>(
    null,
  );

// ======================================
// PROVIDER
// ======================================

export function ComerciosProvider({
  children,
}: {
  children: ReactNode;
}) {

  const {
    parcela,
    zonaNombre,
    subrubroKey,
    bufferMeters,
  } = useSeleccion();

  const { usos, tabla } = useCatalogo();

  // ======================================
  // ESTADOS
  // ======================================

  const [features, setFeatures] =
    useState<ComercioFeature[]>([]);

  const [estado, setEstado] =
    useState<Estado>('idle');

  const [error, setError] =
    useState<string | null>(null);

  const [intento, setIntento] =
    useState(0);

  const [mostrarEnMapa, setMostrarEnMapa] =
    useState(false);

  const [
    comercioEnfocado,
    setComercioEnfocado,
  ] = useState<Comercio | null>(null);

  const [filtrosActivos, setFiltrosActivos] =
    useState<Set<string>>(() => new Set());

// ======================================
// USO PARA ANALIZAR COMPETENCIA DIRECTA
// ======================================

const [seleccionCompetencia, setSeleccionCompetencia] =
  useState<{
    parcela: typeof parcela;
    key: string | null;
  } | null>(null);

// Obtener únicamente los usos correspondientes
// a la zona de la parcela seleccionada.

const usosDisponiblesCompetencia = useMemo(() => {

  if (
    !parcela ||
    !zonaNombre ||
    usos.status !== 'ready'
  ) {
    return [];
  }

  const keys =
    usos.data.zonaASubrubros.get(zonaNombre) ??
    new Set<string>();

  return usos.data.subrubros
    .filter((actividad) =>
      keys.has(actividad.key),
    )
    .map((actividad) => ({
      key: actividad.key,
      nombre: actividad.subrubro,
      condicion:
        usos.data.zonaSubrubroValor.get(
          `${zonaNombre}|||${actividad.key}`,
        ) ?? null,
    }))
    .sort((a, b) =>
      a.nombre.localeCompare(b.nombre, 'es'),
    );

}, [parcela, zonaNombre, usos]);

// Si el usuario eligió un uso desde la parcela,
// utilizarlo. En caso contrario, recuperar el uso
// de la búsqueda original, si existe.

const candidatoCompetencia =
  seleccionCompetencia &&
  seleccionCompetencia.parcela === parcela
    ? seleccionCompetencia.key
    : subrubroKey;

// Verificar que el uso corresponda a la zona.

const usoCompetencia =
  usosDisponiblesCompetencia.find(
    (uso) => uso.key === candidatoCompetencia,
  );

const usoCompetenciaKey =
  usoCompetencia?.key ?? null;

const usoCompetenciaNombre =
  usoCompetencia?.nombre ?? null;

const analisisCompetenciaActivo =
  usoCompetenciaKey !== null;

// Seleccionar un uso sin modificar la parcela
// ni las geometrías que ya están cargadas.

const seleccionarUsoCompetencia = useCallback(
  (key: string | null) => {

    setSeleccionCompetencia({
      parcela,
      key,
    });

    setComercioEnfocado(null);

  },
  [parcela],
);

// Limpiar la selección manual al cambiar de parcela.

useEffect(() => {

  setSeleccionCompetencia(null);

}, [parcela, subrubroKey]);

  // ======================================
  // GENERAR BUFFER GEOGRÁFICO
  // ======================================

  const buffer = useMemo(() => {

    if (!parcela?.geometry) return null;

    try {

      const centro = centroid(parcela);

      return circle(
        centro,
        bufferMeters / 1000,
        {
          units: 'kilometers',
          steps: 64,
        },
      );

    } catch (err) {

      console.error(
        'Error al generar el buffer:',
        err,
      );

      return null;
    }

  }, [parcela, bufferMeters]);

  // ======================================
  // CONSULTAR COMERCIOS EN ARCGIS
  // ======================================

  useEffect(() => {

    setFeatures([]);
    setError(null);
    setComercioEnfocado(null);

    if (!buffer) {
      setEstado('idle');
      return;
    }

    const controller = new AbortController();

    setEstado('loading');

    // Evitar peticiones excesivas mientras
    // el usuario modifica el radio de búsqueda.

    const timer = window.setTimeout(
      async () => {

        try {

          const limites = bbox(buffer);

          const rectangulo: BBox = [
            limites[0],
            limites[1],
            limites[2],
            limites[3],
          ];

          const resultado =
            await fetchComerciosEnBBox(
              rectangulo,
              {
                signal: controller.signal,
              },
            );

          if (controller.signal.aborted) {
            return;
          }

          setFeatures(resultado);
          setEstado('ready');

        } catch (err) {

          if (controller.signal.aborted) {
            return;
          }

          setEstado('error');

          setError(
            err instanceof Error
              ? err.message
              : 'Error al consultar comercios.',
          );
        }

      },
      350,
    );

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };

  }, [buffer, intento]);

  // ======================================
  // PROCESAR TODOS LOS COMERCIOS
  // ======================================

const comerciosTotales = useMemo(() => {

  if (
    !buffer ||
    tabla.status !== 'ready' ||
    usos.status !== 'ready'
  ) {
    return [];
  }

  // La competencia directa solamente se
  // analiza cuando existe un uso específico.

  const usosComparacion = usoCompetenciaKey
    ? [usoCompetenciaKey]
    : [];

  return procesarComercios(
    features,
    buffer,
    usosComparacion,
    tabla.data,
  );

}, [
  features,
  buffer,
  tabla,
  usos,
  usoCompetenciaKey,
]);


  // ======================================
  // ACTIVIDADES DISPONIBLES PARA FILTRAR
  // ======================================

  // Las actividades del modal se obtienen
  // de todos los comercios del buffer,
  // independientemente del filtro aplicado.

  const actividadesDisponibles = useMemo(
    () => contarActividades(comerciosTotales),
    [comerciosTotales],
  );

  // ======================================
  // COMERCIOS FILTRADOS
  // ======================================

  const comercios = useMemo(
    () => filtrarComercios(
      comerciosTotales,
      filtrosActivos,
    ),
    [comerciosTotales, filtrosActivos],
  );

  // ======================================
  // APLICAR FILTROS
  // ======================================

  const aplicarFiltros = useCallback(
    (keys: string[]) => {

      setFiltrosActivos(
        new Set(keys),
      );

      setComercioEnfocado(null);

    },
    [],
  );

  // ======================================
  // LIMPIAR FILTROS
  // ======================================

  const limpiarFiltros = useCallback(() => {

    setFiltrosActivos(
      new Set<string>(),
    );

    setComercioEnfocado(null);

  }, []);

  // ======================================
  // AGREGAR O QUITAR UN FILTRO
  // ======================================

  const alternarFiltro = useCallback(
    (key: string) => {

      setFiltrosActivos((actual) => {

        const siguiente = new Set(actual);

        if (siguiente.has(key)) {

          siguiente.delete(key);

        } else {

          siguiente.add(key);

        }

        return siguiente;

      });

      setComercioEnfocado(null);

    },
    [],
  );

  // ======================================
  // RESTABLECER FILTROS AL CAMBIAR PARCELA
  // ======================================

  useEffect(() => {

    limpiarFiltros();

  }, [parcela, limpiarFiltros]);

  // ======================================
  // VALIDAR FILTROS AL CAMBIAR EL RADIO
  // ======================================

  useEffect(() => {

    // Esperar a que finalice la consulta
    // y estén disponibles los catálogos.

    if (
      !buffer ||
      estado !== 'ready' ||
      tabla.status !== 'ready' ||
      usos.status !== 'ready'
    ) {
      return;
    }

    const disponibles = new Set(
      actividadesDisponibles.map(
        (actividad) => actividad.key,
      ),
    );

    setFiltrosActivos((actual) => {

      const siguiente = new Set(
        Array.from(actual).filter(
          (key) => disponibles.has(key),
        ),
      );

      // Evitar actualizaciones innecesarias.

      return siguiente.size === actual.size
        ? actual
        : siguiente;

    });

  }, [
    actividadesDisponibles,
    estado,
    buffer,
    tabla.status,
    usos.status,
  ]);

  // ======================================
  // AGRUPAR COMERCIOS POR UBICACIÓN
  // ======================================

  // Los marcadores se generan a partir de
  // los comercios filtrados.

  const grupos = useMemo(
    () => agruparPorUbicacion(comercios),
    [comercios],
  );

  // ======================================
  // CALCULAR ESTADÍSTICAS
  // ======================================

  // Los cuatro indicadores se recalculan
  // automáticamente al aplicar filtros.

  const estadisticas = useMemo(
    () => calcularEstadisticas(comercios),
    [comercios],
  );

  // ======================================
  // ESTADO FINAL DE LA CONSULTA
  // ======================================

  const estadoFinal: Estado =
    buffer && (
      tabla.status === 'error' ||
      usos.status === 'error'
    )
      ? 'error'
      : buffer &&
        estado === 'ready' &&
        (
          tabla.status !== 'ready' ||
          usos.status !== 'ready'
        )
        ? 'loading'
        : estado;

  const errorFinal =
    tabla.status === 'error'
      ? tabla.message
      : usos.status === 'error'
        ? usos.message
        : error;

  // ======================================
  // ACTUALIZAR COMERCIOS
  // ======================================

  const refrescar = useCallback(() => {

    setIntento((actual) => actual + 1);

  }, []);

  // ======================================
  // ENFOCAR COMERCIO EN EL MAPA
  // ======================================

  const enfocarComercio = useCallback(
    (comercio: Comercio) => {

      setComercioEnfocado({
        ...comercio,
      });

    },
    [],
  );

  // ======================================
  // EXPONER DATOS Y FUNCIONES
  // ======================================

  return (

    <ComerciosContext.Provider
      value={{
usoCompetenciaKey,
usoCompetenciaNombre,
analisisCompetenciaActivo,
usosDisponiblesCompetencia,
seleccionarUsoCompetencia,
        buffer,

        comerciosTotales,
        comercios,

        actividadesDisponibles,

        grupos,
        estadisticas,

        estado: estadoFinal,
        error: errorFinal,

        mostrarEnMapa,
        setMostrarEnMapa,

        comercioEnfocado,
        enfocarComercio,

        filtrosActivos,

        aplicarFiltros,
        limpiarFiltros,
        alternarFiltro,

        refrescar,

      }}
    >

      {children}

    </ComerciosContext.Provider>

  );
}

// ======================================
// HOOK PARA CONSUMIR EL CONTEXTO
// ======================================

export function useComercios() {

  const context = useContext(
    ComerciosContext,
  );

  if (!context) {

    throw new Error(
      'useComercios requiere ComerciosProvider',
    );

  }

  return context;
}
