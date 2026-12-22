import { ENDPOINTS, LAYERS } from '../config/constants';
import { escapeSql } from '../utils/text';
import { esAbort, queryAll, type RequestOptions } from './arcgis';
import type { IndicadorUrbano, ParcelaFeature, ZonaFeature } from './types';

const capaUrl = (capa: number) => `${ENDPOINTS.zonificacion}/${capa}/query`;

export interface ZonasData {
  porId: Map<number, ZonaFeature>;
  /** nombre de zona → objectid */
  idPorNombre: Map<string, number>;
}

/** Capa 1: polígonos de zonificación. */
export async function fetchZonas(req: RequestOptions = {}): Promise<ZonasData> {
  const feats = await queryAll<ZonaFeature>(
    capaUrl(LAYERS.zonas),
    {
      where: '1=1',
      outFields: 'objectid,nombre_zon',
      returnGeometry: true,
      f: 'geojson',
      outSR: 4326,
    },
    req,
  );

  const porId = new Map<number, ZonaFeature>();
  const idPorNombre = new Map<string, number>();
  for (const f of feats) {
    const id = f.properties?.objectid;
    const nombre = f.properties?.nombre_zon;
    if (id && nombre) {
      porId.set(id, f);
      idPorNombre.set(nombre, id);
    }
  }
  return { porId, idPorNombre };
}

export interface ParcelasOptions extends RequestOptions {
  /** Si se da, primero se buscan las parcelas a 800 m del punto (más rápido en zonas grandes). */
  cerca?: { lng: number; lat: number };
}

/** Capa 0: parcelas de una zona. */
export async function fetchParcelasPorZona(
  zonaNombre: string,
  { cerca, ...req }: ParcelasOptions = {},
): Promise<ParcelaFeature[]> {
  const base = {
    where: `nombre_zon = '${escapeSql(zonaNombre)}'`,
    outFields: '*',
    returnGeometry: true,
    f: 'geojson',
    outSR: 4326,
  } as const;
  const url = capaUrl(LAYERS.parcelas);

  if (cerca) {
    try {
      const cercanas = await queryAll<ParcelaFeature>(
        url,
        {
          ...base,
          geometry: `${cerca.lng},${cerca.lat}`,
          geometryType: 'esriGeometryPoint',
          inSR: 4326,
          spatialRel: 'esriSpatialRelIntersects',
          distance: 800,
          units: 'esriSRUnit_Meter',
        },
        { ...req, pageSize: 5000 },
      );
      if (cercanas.length) return cercanas;
    } catch (err) {
      if (esAbort(err)) throw err;
      // Si falla la consulta por cercanía se usa la consulta completa.
    }
  }
  return queryAll<ParcelaFeature>(url, base, { ...req, pageSize: 5000 });
}

/** Capa 2: indicadores urbanos (FOS, FOT, alturas…) de una zona. */
export async function fetchIndicadores(
  zonaNombre: string,
  req: RequestOptions = {},
): Promise<IndicadorUrbano[]> {
  const feats = await queryAll<{ attributes?: IndicadorUrbano }>(
    capaUrl(LAYERS.indicadores),
    {
      where: `zona = '${escapeSql(zonaNombre)}'`,
      outFields: '*',
      returnGeometry: false,
      f: 'json',
    },
    { timeoutMs: 15_000, ...req, pageSize: 200 },
  );
  return feats.map((f) => f.attributes ?? {});
}

/** Buscar una parcela mediante coordenadas geográficas. */
export async function fetchParcelaPorCoordenadas(
  lng: number,
  lat: number,
  req: RequestOptions = {},
): Promise<ParcelaFeature[]> {
  return queryAll<ParcelaFeature>(
    capaUrl(LAYERS.parcelas),
    {
      where: '1=1',
      geometry: `${lng},${lat}`,
      geometryType: 'esriGeometryPoint',
      inSR: 4326,
      spatialRel: 'esriSpatialRelIntersects',
      outFields: '*',
      returnGeometry: true,
      f: 'geojson',
      outSR: 4326,
    },
    req,
  );
}

/** Buscar una parcela por padrón o nomenclatura. */
export async function fetchParcelaPorPadron(
  padron: string,
  req: RequestOptions = {},
): Promise<ParcelaFeature[]> {
  const valor = escapeSql(padron.trim());

  if (!valor) return [];

  return queryAll<ParcelaFeature>(
    capaUrl(LAYERS.parcelas),
    {
      where: `par_pad_mu = '${valor}' OR par_nomenc = '${valor}'`,
      outFields: '*',
      returnGeometry: true,
      f: 'geojson',
      outSR: 4326,
    },
    req,
  );
}

/**
 * Parcelas que intersectan la envolvente de la búsqueda comercial.
 * Solo se solicitan los identificadores y las geometrías necesarios para
 * asociar puntos de competencia; no se repiten las consultas por comercio.
 */
export async function fetchParcelasEnBBox(
  limites: [number, number, number, number],
  req: RequestOptions = {},
): Promise<ParcelaFeature[]> {
  if (
    !limites.every(Number.isFinite) ||
    limites[0] > limites[2] ||
    limites[1] > limites[3]
  ) {
    throw new Error('Los límites de la búsqueda de parcelas no son válidos.');
  }

  const resultado = await queryAll<ParcelaFeature>(
    capaUrl(LAYERS.parcelas),
    {
      where: '1=1',
      geometry: limites.join(','),
      geometryType: 'esriGeometryEnvelope',
      inSR: 4326,
      spatialRel: 'esriSpatialRelIntersects',
      outFields: 'objectid,par_pad_mu,par_nomenc',
      orderByFields: 'objectid ASC',
      returnGeometry: true,
      f: 'geojson',
      outSR: 4326,
    },
    { ...req, pageSize: 2000 },
  );

  return resultado.filter((feature) =>
    feature.geometry?.type === 'Polygon' ||
    feature.geometry?.type === 'MultiPolygon',
  );
}
