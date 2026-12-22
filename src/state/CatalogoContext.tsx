import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { esAbort } from '../api/arcgis';
import { fetchCatalogoUsos, fetchTablaIntermedia, type CatalogoUsos, type TablaIntermedia } from '../api/usos';
import { fetchZonas, type ZonasData } from '../api/zonas';

export type Recurso<T> =
  | { status: 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'error'; message: string };

export interface Catalogo {
  usos: Recurso<CatalogoUsos>;
  tabla: Recurso<TablaIntermedia>;
  zonas: Recurso<ZonasData>;
  /** Vuelve a pedir todo (botón "Reintentar"). */
  recargar: () => void;
}

const loading = { status: 'loading' } as const;

const CatalogoContext = createContext<Catalogo | null>(null);

function mensaje(err: unknown): string {
  return err instanceof Error ? err.message : 'Error desconocido';
}

/**
 * Carga al iniciar los tres catálogos que necesita casi toda la app:
 * usos por zona, tabla intermedia y polígonos de zonas. Corren en paralelo y
 * fallan de forma independiente (como en la versión original).
 */
export function CatalogoProvider({ children }: { children: ReactNode }) {
  const [usos, setUsos] = useState<Recurso<CatalogoUsos>>(loading);
  const [tabla, setTabla] = useState<Recurso<TablaIntermedia>>(loading);
  const [zonas, setZonas] = useState<Recurso<ZonasData>>(loading);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    function cargar<T>(
      fn: (o: { signal: AbortSignal }) => Promise<T>,
      set: (r: Recurso<T>) => void,
    ) {
      set(loading);
      fn({ signal }).then(
        (data) => set({ status: 'ready', data }),
        (err) => {
          if (!esAbort(err)) set({ status: 'error', message: mensaje(err) });
        },
      );
    }

    cargar(fetchCatalogoUsos, setUsos);
    cargar(fetchTablaIntermedia, setTabla);
    cargar(fetchZonas, setZonas);

    return () => controller.abort();
  }, [intento]);

  const recargar = useCallback(() => setIntento((n) => n + 1), []);
  const value = useMemo(() => ({ usos, tabla, zonas, recargar }), [usos, tabla, zonas, recargar]);

  return <CatalogoContext.Provider value={value}>{children}</CatalogoContext.Provider>;
}

export function useCatalogo(): Catalogo {
  const ctx = useContext(CatalogoContext);
  if (!ctx) throw new Error('useCatalogo debe usarse dentro de <CatalogoProvider>');
  return ctx;
}
