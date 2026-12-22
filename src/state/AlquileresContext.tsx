import { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef, type ReactNode } from 'react';
import { fetchAlquileres, vincularAlquileres } from '../api/alquileres';
import { useSeleccion } from './SeleccionContext';
import { coincideParcela, ubicarAlquiler, type AlquilerUbicado } from '../utils/alquileres';

type Estado='loading'|'ready'|'error';
interface Contexto {
  estado:Estado;
  error:string|null;
  vinculando:boolean;
  tipos:string[];
  tipo:string;
  elegirTipo:(tipo:string)=>void;
  visibles:AlquilerUbicado[];
  enParcela:AlquilerUbicado[];
  enfocado:AlquilerUbicado|null;
  solicitudAlquileres:number;
  vista:'listado'|'parcela'|'propiedad';
  abrirAlquiler:(id:string)=>void;
  abrirEnParcela:()=>void;
  limpiarAlquileres:()=>void;
  recargar:()=>void;
}
const Ctx=createContext<Contexto|null>(null);

export function AlquileresProvider({children}:{children:ReactNode}) {
  const {parcela,seleccionarParcela,cargandoParcelas}=useSeleccion();
  const [estado,setEstado]=useState<Estado>('loading');
  const [error,setError]=useState<string|null>(null);
  const [ubicados,setUbicados]=useState<AlquilerUbicado[]>([]);
  const [vinculando,setVinculando]=useState(false);
  const [tipo,setTipo]=useState('');
  const [foco,setFoco]=useState<string|null>(null);
  const [vista,setVista]=useState<Contexto['vista']>('listado');
  const [solicitudAlquileres,setSolicitud]=useState(0);
  const [intento,setIntento]=useState(0);
  const recargar=useCallback(()=>setIntento(n=>n+1),[]);
  useEffect(()=>{
    const controller=new AbortController(), signal=controller.signal;
    setEstado('loading');setError(null);setUbicados([]);setVinculando(false);setFoco(null);
    void (async()=>{
      try {
        const datos=await fetchAlquileres({signal});
        if(signal.aborted)return;
        setUbicados(datos.map(a=>ubicarAlquiler(a,null,null)));
        setEstado('ready');
        if (!datos.length) return;
        setVinculando(true);
        await vincularAlquileres(datos,{signal},(lista,completo)=>{
          if(signal.aborted)return;
          setUbicados(lista);if(completo)setVinculando(false);
        });
      }catch(err){
        if(signal.aborted)return;
        setEstado('error');setError(err instanceof Error?err.message:'No se pudo consultar los alquileres.');
      }finally{if(!signal.aborted)setVinculando(false);}
    })();
    return ()=>controller.abort();
  },[intento]);

  const tipos=useMemo(()=>[...new Set(ubicados.map(u=>u.alquiler.propertyType))].sort((a,b)=>a.localeCompare(b,'es')),[ubicados]);
  const visibles=useMemo(()=>tipo?ubicados.filter(u=>u.alquiler.propertyType===tipo):[],[ubicados,tipo]);
  const enParcela=useMemo(()=>parcela?ubicados.filter(u=>u.parcela&&coincideParcela(u.parcela,parcela)):[],[ubicados,parcela]);
  const enfocado=useMemo(()=>ubicados.find(u=>u.alquiler.id===foco)??null,[ubicados,foco]);
  const ultimaParcela=useRef(parcela);
  useEffect(()=>{
    if(ultimaParcela.current===parcela)return;
    ultimaParcela.current=parcela;
    if(enfocado?.parcela&&parcela&&coincideParcela(enfocado.parcela,parcela))return;
    setFoco(null);setVista(parcela?'parcela':'listado');
  },[parcela,enfocado]);
  const elegirTipo=useCallback((t:string)=>{
    setTipo(t);setFoco(null);setVista('listado');if(t)setSolicitud(n=>n+1);
  },[]);
  const abrirAlquiler=useCallback((id:string)=>{
    const u=ubicados.find(x=>x.alquiler.id===id);if(!u)return;
    setFoco(id);setVista('propiedad');
    if(u.parcela&&!cargandoParcelas&&(!parcela||!coincideParcela(parcela,u.parcela))) seleccionarParcela(u.parcela);
    setSolicitud(n=>n+1);
  },[ubicados,cargandoParcelas,parcela,seleccionarParcela]);
  const abrirEnParcela=useCallback(()=>{setFoco(null);setVista('parcela');setSolicitud(n=>n+1);},[]);
  const limpiarAlquileres=useCallback(()=>{setTipo('');setFoco(null);setVista('listado');},[]);
  return <Ctx.Provider value={{estado,error,vinculando,tipos,tipo,elegirTipo,visibles,enParcela,enfocado,solicitudAlquileres,vista,abrirAlquiler,abrirEnParcela,limpiarAlquileres,recargar}}>{children}</Ctx.Provider>;
}
export function useAlquileres(){
  const c=useContext(Ctx);
  if(!c)throw new Error('useAlquileres debe utilizarse dentro de AlquileresProvider');
  return c;
}
