import { ENDPOINTS } from '../config/constants';
import { queryAll, type RequestOptions } from './arcgis';
import type { ComercioFeature } from './types';

export type BBox = [oeste: number, sur: number, este: number, norte: number];

/**
 * Comercios dentro de un rectángulo. El filtrado exacto contra el buffer circular,
 * el agrupamiento por local y el cálculo de antigüedad se hacen en el Paso 7.
 */
export async function fetchComerciosEnBBox(
  bbox: BBox,
  req: RequestOptions = {},
): Promise<ComercioFeature[]> {
  const feats = await queryAll<ComercioFeature>(
    ENDPOINTS.comercios,
    {
      geometry: bbox.join(','),
      geometryType: 'esriGeometryEnvelope',
      inSR: 4326,
      spatialRel: 'esriSpatialRelIntersects',
      outFields: 'nombre_fantasia,calle,numero,desc_full,comercio_id,conteo_dias_act',
      returnGeometry: true,
      f: 'geojson',
    },
    req,
  );
  return feats.filter((f) => f.geometry?.type === 'Point');
}
