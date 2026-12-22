
import {
  createContext,
  useContext,
  useState,
  useCallback,
  useRef,
  useEffect,
  type ReactNode,
} from 'react';

import {
  fetchParcelasPorZona,
  fetchParcelaPorCoordenadas,
  fetchParcelaPorPadron,
} from '../api/zonas';
import type { ParcelaFeature } from '../api/types';
import { DEFAULT_BUFFER_METERS } from '../config/constants';

interface Seleccion {
  subrubroKey: string | null;
  zonaNombre: string | null;
  zonaParcelasCargada: string | null;
  parcela: ParcelaFeature | null;
  parcelas: ParcelaFeature[];
  bufferMeters: number;
  cargandoParcelas: boolean;
  errorParcelas: string | null;
buscarPorCoordenadas: (
  lng: number,
  lat: number
) => Promise<void>;

buscarPorPadron: (
  padron: string
) => Promise<void>;
  seleccionarSubrubro: (key: string | null) => void;

  seleccionarZona: (
    nombre: string,
    cerca?: { lng: number; lat: number }
  ) => Promise<void>;

  seleccionarParcela: (parcela: ParcelaFeature) => void;
  setBufferMeters: (metros: number) => void;
  resetear: () => void;
  solicitudIndicadores: number;
  abrirIndicadores: () => void;
  solicitudComercios: number;
  abrirComercios: () => void;
}

const SeleccionContext = createContext<Seleccion | null>(null);

export function SeleccionProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [subrubroKey, setSubrubroKey] =
    useState<string | null>(null);

  const [zonaNombre, setZonaNombre] =
    useState<string | null>(null);

  const [zonaParcelasCargada, setZonaParcelasCargada] =
    useState<string | null>(null);

  const [parcela, setParcela] =
    useState<ParcelaFeature | null>(null);

  const [parcelas, setParcelas] =
    useState<ParcelaFeature[]>([]);

  const [bufferMeters, setBufferMeters] =
    useState(DEFAULT_BUFFER_METERS);

  const [cargandoParcelas, setCargandoParcelas] =
    useState(false);

  const [errorParcelas, setErrorParcelas] =
    useState<string | null>(null);

  const [solicitudIndicadores, setSolicitudIndicadores] = useState(0);

  const abrirIndicadores = useCallback(() => {
    setSolicitudIndicadores((actual) => actual + 1);
  }, []);

  const [solicitudComercios, setSolicitudComercios] = useState(0);
  const abrirComercios = useCallback(() => {
    setSolicitudComercios((actual) => actual + 1);
  }, []);

  const controllerRef =
    useRef<AbortController | null>(null);

  useEffect(() => {
    return () => controllerRef.current?.abort();
  }, []);

  const limpiarGeometrias = useCallback(() => {
    controllerRef.current?.abort();

    setZonaNombre(null);
    setZonaParcelasCargada(null);
    setParcela(null);
    setParcelas([]);
    setCargandoParcelas(false);
    setErrorParcelas(null);
  }, []);

  const seleccionarSubrubro = useCallback(
    (key: string | null) => {
      limpiarGeometrias();
      setSubrubroKey(key);
    },
    [limpiarGeometrias]
  );

  const seleccionarZona = useCallback(
    async (
      nombre: string,
      cerca?: { lng: number; lat: number }
    ) => {
      controllerRef.current?.abort();

      const controller = new AbortController();
      controllerRef.current = controller;

      setZonaNombre(nombre);
      setZonaParcelasCargada(null);
      setParcela(null);
      setParcelas([]);
      setCargandoParcelas(true);
      setErrorParcelas(null);

      try {
        const resultado = await fetchParcelasPorZona(
          nombre,
          {
            cerca,
            signal: controller.signal,
          }
        );

        if (controller.signal.aborted) return;

        setParcelas(resultado);
        // Una consulta por cercanía no representa toda la zona.
        if (!cerca && resultado.length) setZonaParcelasCargada(nombre);

        if (!resultado.length) {
          setErrorParcelas(
            'No se encontraron parcelas para esta zona.'
          );
        }
      } catch (error) {
        if (controller.signal.aborted) return;

        setErrorParcelas(
          error instanceof Error
            ? error.message
            : 'Error al cargar parcelas'
        );
      } finally {
        if (!controller.signal.aborted) {
          setCargandoParcelas(false);
        }
      }
    },
    []
  );

  const seleccionarParcela = useCallback(
    (feature: ParcelaFeature) => {
      setParcela(feature);
      if (feature.properties.nombre_zon) {
        setZonaNombre(feature.properties.nombre_zon);
      }
      setErrorParcelas(null);
    },
    []
  );

const ejecutarBusquedaParcela = useCallback(
  async (
    consulta: (
      signal: AbortSignal
    ) => Promise<ParcelaFeature[]>
  ) => {
    controllerRef.current?.abort();

    const controller = new AbortController();
    controllerRef.current = controller;

    setCargandoParcelas(true);
    setErrorParcelas(null);
    setParcela(null);
    setParcelas([]);
    setZonaNombre(null);
    setZonaParcelasCargada(null);

    try {
      const resultados = await consulta(
        controller.signal
      );

      if (controller.signal.aborted) return;

      if (!resultados.length) {
        setErrorParcelas(
          'No se encontró una parcela en la ubicación indicada.'
        );
        return;
      }

      const feature = resultados[0];

      setParcela(feature);
      setParcelas([feature]);

      setZonaNombre(
        feature.properties.nombre_zon ?? null
      );

    } catch (error) {
      if (controller.signal.aborted) return;

      setErrorParcelas(
        error instanceof Error
          ? error.message
          : 'Error al buscar la parcela.'
      );
    } finally {
      if (!controller.signal.aborted) {
        setCargandoParcelas(false);
      }
    }
  },
  []
);

const buscarPorCoordenadas = useCallback(
  async (lng: number, lat: number) => {
    await ejecutarBusquedaParcela(
      (signal) =>
        fetchParcelaPorCoordenadas(
          lng,
          lat,
          { signal }
        )
    );
  },
  [ejecutarBusquedaParcela]
);

const buscarPorPadron = useCallback(
  async (padron: string) => {
    setSubrubroKey(null);

    await ejecutarBusquedaParcela(
      (signal) =>
        fetchParcelaPorPadron(
          padron,
          { signal }
        )
    );
  },
  [ejecutarBusquedaParcela]
);

  const resetear = useCallback(() => {
    limpiarGeometrias();
    setSubrubroKey(null);
    setBufferMeters(DEFAULT_BUFFER_METERS);
  }, [limpiarGeometrias]);

  return (
    <SeleccionContext.Provider
      value={{
        subrubroKey,
        zonaNombre,
        zonaParcelasCargada,
        parcela,
        parcelas,
        bufferMeters,
        cargandoParcelas,
        errorParcelas,
        seleccionarSubrubro,
        seleccionarZona,
        seleccionarParcela,
        setBufferMeters,
        resetear,
        solicitudIndicadores,
        abrirIndicadores,
        solicitudComercios,
        abrirComercios,
        buscarPorCoordenadas,
buscarPorPadron,
      }}
    >
      {children}
    </SeleccionContext.Provider>
  );
}

export function useSeleccion() {
  const context = useContext(SeleccionContext);

  if (!context) {
    throw new Error(
      'useSeleccion debe utilizarse dentro de SeleccionProvider'
    );
  }

  return context;
}
