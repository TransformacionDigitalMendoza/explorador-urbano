import { createContext, useContext, useState, type ReactNode, type Dispatch, type SetStateAction } from 'react';
import type { ParcelaFeature } from '../api/types';
import type { ModeloVolumetrico } from '../utils/volumetriaUrbana';

export type ModoVolumetria = 'volumen' | 'planta';
export interface EscenaVolumetria {
  parcela: ParcelaFeature;
  modelo: ModeloVolumetrico;
  modo: ModoVolumetria;
  solicitud: number;
}
interface Estado {
  escena: EscenaVolumetria | null;
  setEscena: Dispatch<SetStateAction<EscenaVolumetria | null>>;
}
const Context = createContext<Estado | null>(null);

export function VolumetriaProvider({ children }: { children: ReactNode }) {
  const [escena, setEscena] = useState<EscenaVolumetria | null>(null);
  return <Context.Provider value={{ escena, setEscena }}>{children}</Context.Provider>;
}
export function useVolumetria() {
  const ctx = useContext(Context);
  if (!ctx) throw new Error('Falta VolumetriaProvider');
  return ctx;
}
