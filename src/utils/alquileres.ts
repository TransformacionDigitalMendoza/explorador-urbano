import { bbox, booleanPointInPolygon, point, pointOnFeature } from '@turf/turf';
import type { Feature, Polygon, MultiPolygon } from 'geojson';
import type { ParcelaFeature } from '../api/types';
import { MAP_BOUNDS } from '../config/constants';

export type Coordenadas = [number, number];
export type LimiteCapital = Feature<Polygon | MultiPolygon>[];
export type FilaFeed = Record<string, unknown>;
export interface Alquiler {
  id: string;
  url: string;
  title: string;
  propertyType: string;
  address: string;
  coordenadas: Coordenadas;
  currency: string;
  price: number | null;
  m2: number | null;
  m2Covered: number | null;
  city: string;
}
export interface AlquilerUbicado {
  alquiler: Alquiler;
  parcela: ParcelaFeature | null;
  metodo: 'espacial' | 'domicilio' | null;
  coordenadas: Coordenadas;
}
const texto = (x: unknown) => x == null ? '' : String(x).trim();
export function numeroFeed(x: unknown): number | null {
  if (x == null || x === '' || typeof x === 'boolean') return null;
  if (typeof x === 'number') return Number.isFinite(x) ? x : null;
  const s = texto(x).replace(/\s/g, '');
  if (!s) return null;
  const normal = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') :
    /^-?\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '') : s;
  const n = Number(normal);
  return Number.isFinite(n) ? n : null;
}

/** El feed es es_ES: a veces se eliminaron los decimales de coordenadas negativas.
 *  No se infiere signo ni se asigna ubicación a coordenadas vacías. */
export function coordenadaMendoza(x: unknown, min: number, max: number): number | null {
  const s = texto(x).replace(/\s/g, '');
  if (!s) return null;
  const candidato = typeof x === 'number' ? x : Number(s.includes(',') ?
    s.replace(/\./g, '').replace(',', '.') : s);
  if (Number.isFinite(candidato) && candidato >= min && candidato <= max) return candidato;
  // Solo recuperar números enteros anormalmente grandes (o formato de millares).
  const n = typeof x === 'number' ? x : /^-\d+(?:\.\d{3})*$/.test(s) ? Number(s.replace(/\./g, '')) : NaN;
  if (!Number.isFinite(n) || !Number.isInteger(n) || n > -1000000) return null;
  let v = n;
  while (Math.abs(v) >= 100) v /= 10;
  return v >= min && v <= max ? v : null;
}

export function dentroCapital(coords: Coordenadas, limites: LimiteCapital): boolean {
  const [[w,s],[e,n]] = MAP_BOUNDS;
  if (coords[0]<w || coords[0]>e || coords[1]<s || coords[1]>n) return false;
  return limites.some((f) => booleanPointInPolygon(point(coords), f));
}
function urlValida(valor: unknown): string {
  try {
    const u = new URL(texto(valor));
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : '';
  } catch { return ''; }
}

export function procesarFeed(filas: FilaFeed[], limites: LimiteCapital): Alquiler[] {
  const [[w,s],[e,n]] = MAP_BOUNDS;
  const porId = new Map<string, Alquiler>();
  for (const row of filas) {
    const lat = coordenadaMendoza(row.latitude, s, n);
    const lng = coordenadaMendoza(row.longitude, w, e);
    const url = urlValida(row.url);
    if (lat === null || lng === null || !url || !dentroCapital([lng,lat], limites)) continue;
    const tipo = texto(row.propertyType);
    if (!tipo) continue;
    const id = url;
    if (!porId.has(id)) porId.set(id, {
      id, url, title: texto(row.title) || tipo, propertyType: tipo,
      address: texto(row.address), coordenadas: [lng,lat],
      currency: texto(row.currency), price: numeroFeed(row.price),
      m2: numeroFeed(row.m2), m2Covered: numeroFeed(row.m2Covered), city: texto(row.city),
    });
  }
  return [...porId.values()];
}
export function idParcelaAlquiler(p: ParcelaFeature): string {
  const props = p.properties;
  return String(props?.objectid ?? props?.OBJECTID ?? props?.par_nomenc ?? props?.PAR_NOMENC ?? '');
}
export function coincideParcela(a: ParcelaFeature, b: ParcelaFeature): boolean {
  const idA=idParcelaAlquiler(a), idB=idParcelaAlquiler(b);
  return Boolean(idA && idA===idB);
}
export function parcelaEnPunto(coords: Coordenadas, candidatas: ParcelaFeature[]): ParcelaFeature | null {
  const internas: ParcelaFeature[] = [], bordes: ParcelaFeature[] = [];
  const p=point(coords);
  for (const f of candidatas) {
    try {
      const [w,s,e,n]=bbox(f);
      if (coords[0]<w || coords[0]>e || coords[1]<s || coords[1]>n) continue;
      if (booleanPointInPolygon(p,f,{ignoreBoundary:true})) internas.push(f);
      else if (booleanPointInPolygon(p,f)) bordes.push(f);
    } catch { /* geometría irregular */ }
  }
  return internas.length===1 ? internas[0] : internas.length===0 && bordes.length===1 ? bordes[0] : null;
}
export function ubicarAlquiler(a: Alquiler, parcela: ParcelaFeature | null, metodo: AlquilerUbicado['metodo']): AlquilerUbicado {
  if (!parcela) return { alquiler:a, parcela:null, metodo:null, coordenadas:a.coordenadas };
  const c=pointOnFeature(parcela).geometry.coordinates;
  return { alquiler:a, parcela, metodo, coordenadas:[c[0],c[1]] };
}

/** Ejemplos: 9 de Julio 951 piso 6, San Martín 1000, Av. España 1170, M5500... */
export function separarDomicilio(address: string): { calle: string; numero: number } | null {
  const m=address.trim().match(/^(.+?)\s+(\d+)(?=\s*(?:,|$)|\s+(?:piso|dto\.?|depto\.?|dpto\.?|local|oficina|departamento|esquina|pb\b|m\d{4}\b))/i);
  if (!m) return null;
  const numero=Number(m[2]);
  return Number.isSafeInteger(numero)&&numero>0 ? { calle:m[1].trim(),numero } : null;
}
