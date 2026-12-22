import { booleanPointInPolygon, point } from '@turf/turf';
import { ENDPOINTS, MAP_CENTER } from '../config/constants';
import { queryAll, type RequestOptions } from './arcgis';
import { claveDomicilio, normalizarPadron } from './referenciasCompetencia';
import type { ParcelaFeature } from './types';
import {
  type Alquiler, type AlquilerUbicado, type FilaFeed, type LimiteCapital,
  type Coordenadas, procesarFeed, parcelaEnPunto, separarDomicilio,
  ubicarAlquiler, idParcelaAlquiler,
} from '../utils/alquileres';

const BASE = ENDPOINTS.zonificacion.replace(/\/Zonificaci[^/]*\/FeatureServer\/?$/i,'');
const CATASTRO = `${BASE}/Catastro_p%C3%BAblico/FeatureServer/1/query`;
const PARCELAS = `${ENDPOINTS.zonificacion}/0/query`;
const GRID = 0.008;
const MARGEN = 0.0015; // ~140m, solo para obtener polígonos asociados a puntos en la calle.
type Caja = [number,number,number,number];

export async function fetchLimiteCapital(req: RequestOptions): Promise<LimiteCapital> {
  const fs = await queryAll<LimiteCapital[number]>(ENDPOINTS.demarcacion, {
    where:'1=1', outFields:'departamento,objectid', returnGeometry:true,
    f:'geojson', outSR:4326, returnZ:false, returnM:false,
  }, req);
  const pol=fs.filter(f=>f.geometry?.type==='Polygon'||f.geometry?.type==='MultiPolygon');
  const porNombre=pol.filter(f=> {
    const props=f.properties ?? {};
    const nombre=String(Object.entries(props).find(([k])=>k.toLowerCase()==='departamento')?.[1]??'').trim().toLowerCase();
    return nombre==='capital'||nombre==='ciudad de mendoza';
  });
  const contiene = (f: LimiteCapital[number])=>booleanPointInPolygon(point(MAP_CENTER),f);
  if (porNombre.length && porNombre.some(contiene)) return porNombre;
  if (!porNombre.length) {
    const porCentro=pol.filter(contiene);
    if (porCentro.length===1) return porCentro;
  }
  throw new Error('No se pudo verificar la demarcación oficial de Capital. No se muestran ofertas fuera de límites.');
}

export async function fetchAlquileres(req: RequestOptions = {}): Promise<Alquiler[]> {
  // El proxy de Vite sigue disponible en local. Pages no ejecuta servidores:
  // recibe una instantánea JSON generada por GitHub Actions.
  const endpoint = import.meta.env.VITE_GITHUB_PAGES === 'true'
    ? `${import.meta.env.BASE_URL}api/alquileres.json`
    : '/api/alquileres';
  const res=await fetch(endpoint, { signal:req.signal, headers:{Accept:'application/json'} });
  if (!res.ok) throw new Error('No se pudo consultar el feed de alquileres. Revisá la conexión de Apps Script.');
  const json: unknown = await res.json();
  if (!json || typeof json!=='object'||!('rows' in json)||!Array.isArray(json.rows)||
      !('limite' in json)||!Array.isArray(json.limite)||!json.limite.length) throw new Error('El feed no devolvió datos y límites válidos.');
  const limite=(json.limite as LimiteCapital).filter(f=>f.geometry?.type==='Polygon'||f.geometry?.type==='MultiPolygon');
  if(!limite.some(f=>booleanPointInPolygon(point(MAP_CENTER),f))) throw new Error('La respuesta no contiene el límite de Capital.');
  return procesarFeed(json.rows as FilaFeed[],limite);
}

async function porCaja(caja:Caja,req:RequestOptions):Promise<ParcelaFeature[]> {
  return queryAll<ParcelaFeature>(PARCELAS,{
    where:'1=1',geometry:caja.join(','),geometryType:'esriGeometryEnvelope',
    inSR:4326,outSR:4326,spatialRel:'esriSpatialRelIntersects',
    outFields:'objectid,par_pad_mu,par_nomenc,nombre_zon',orderByFields:'objectid ASC',
    returnGeometry:true,f:'geojson',
  },{...req,pageSize:2000});
}

function gruposArea(alquileres:readonly Alquiler[]) {
  const grupos=new Map<string,{caja:Caja; alquileres:Alquiler[]}>();
  for (const a of alquileres) {
    const [x,y]=a.coordenadas;
    const col=Math.floor(x/GRID), fila=Math.floor(y/GRID), key=`${col}:${fila}`;
    let g=grupos.get(key);
    if (!g) {
      g={caja:[col*GRID-MARGEN,fila*GRID-MARGEN,(col+1)*GRID+MARGEN,(fila+1)*GRID+MARGEN],alquileres:[]};
      grupos.set(key,g);
    }
    g.alquileres.push(a);
  }
  return [...grupos.values()];
}

async function paralelizar<T>(items:T[], accion:(item:T)=>Promise<void>, signal?:AbortSignal) {
  let i=0;
  await Promise.all(Array.from({length:Math.min(4,items.length)},async()=>{
    while(i<items.length && !signal?.aborted) { const item=items[i++]; await accion(item); }
  }));
  if (signal?.aborted) throw new DOMException('Consulta cancelada','AbortError');
}

async function domiciliosCatastro(sinParcela:Alquiler[], req:RequestOptions) {
  const claves=new Set<string>(), alturas=new Set<number>();
  for (const a of sinParcela) {
    const d=separarDomicilio(a.address);
    if (!d) continue;
    claves.add(claveDomicilio(d.calle,d.numero)); alturas.add(d.numero);
  }
  const nums=[...alturas], lotes:number[][]=[];
  for(let i=0;i<nums.length;i+=60) lotes.push(nums.slice(i,i+60));
  const mapa=new Map<string,Set<string>>();
  await paralelizar(lotes,async(lote)=>{
    const rows=await queryAll<{attributes?:{calle?:unknown;numero?:unknown;par_pad_mun_bd?:unknown}}>(CATASTRO,{
      where:`numero IN (${lote.join(',')})`,outFields:'calle,numero,par_pad_mun_bd',
      orderByFields:'objectid ASC',returnGeometry:false,f:'json',
    },{...req,pageSize:2000});
    for (const {attributes:a} of rows) {
      if (!a) continue;
      const key=claveDomicilio(a.calle,a.numero), padron=normalizarPadron(a.par_pad_mun_bd);
      if (!padron||!claves.has(key)) continue;
      const set=mapa.get(key)??new Set<string>();set.add(padron);mapa.set(key,set);
    }
  },req.signal);
  return mapa;
}

function distanciaAprox(a:Coordenadas,b:Coordenadas) {
  return Math.hypot((a[0]-b[0])*111320*Math.cos(a[1]*Math.PI/180),(a[1]-b[1])*111320);
}

/** Procesamiento por celdas, no una llamada por publicación. Fallos parciales no inventan parcelas. */
export async function vincularAlquileres(
  alquileres:readonly Alquiler[], req:RequestOptions,
  avance?:(ubicados:AlquilerUbicado[],completo:boolean)=>void,
):Promise<AlquilerUbicado[]> {
  const salida=new Map(alquileres.map(a=>[a.id,ubicarAlquiler(a,null,null)]));
  const candidatos=new Map<string,ParcelaFeature[]>();
  const publicar=()=>avance?.([...salida.values()],false);
  await paralelizar(gruposArea(alquileres),async(g)=>{
    try {
      const raw=await porCaja(g.caja,req);
      const unicas=new Map<string,ParcelaFeature>();
      for(const p of raw) if(p.geometry?.type==='Polygon'||p.geometry?.type==='MultiPolygon') {
        const id=idParcelaAlquiler(p);if(id) unicas.set(id,p);
      }
      const fs=[...unicas.values()];
      for(const a of g.alquileres) {
        candidatos.set(a.id,fs);
        const p=parcelaEnPunto(a.coordenadas,fs);
        if(p) salida.set(a.id,ubicarAlquiler(a,p,'espacial'));
      }
      publicar();
    } catch(err) {
      if(req.signal?.aborted) throw err;
      console.warn('[Alquileres] Área sin parcelas consultables',err);
    }
  },req.signal);
  const pendientes=alquileres.filter(a=>!salida.get(a.id)?.parcela&&candidatos.has(a.id));
  try {
    const domicilios=await domiciliosCatastro(pendientes,req);
    for(const a of pendientes) {
      const d=separarDomicilio(a.address);if(!d) continue;
      const padrones=domicilios.get(claveDomicilio(d.calle,d.numero));
      if(padrones?.size!==1) continue;
      const padron=[...padrones][0];
      const fs=(candidatos.get(a.id)??[]).filter(p=>normalizarPadron(p.properties?.par_pad_mu??p.properties?.PAR_PAD_MU)===padron);
      if(fs.length!==1) continue;
      const ubicacion=ubicarAlquiler(a,fs[0],'domicilio');
      if(distanciaAprox(a.coordenadas,ubicacion.coordenadas)<=180) salida.set(a.id,ubicacion);
    }
  } catch(err) {
    if(req.signal?.aborted) throw err;
    console.warn('[Alquileres] No se completó el cruce por domicilio',err);
  }
  const resultado=[...salida.values()];
  avance?.(resultado,true);
  return resultado;
}
