
import type {
  Feature,
  Geometry,
} from 'geojson';

import { queryAll } from './arcgis';

import type {
  CapaPOI,
} from '../config/capasPOI';

export interface PropiedadesPOI {
  [key: string]: unknown;
}

export type POIFeature = Feature<
  Geometry,
  PropiedadesPOI
>;

export async function fetchCapaPOI(
  capa: CapaPOI,
  signal?: AbortSignal,
): Promise<POIFeature[]> {

  return queryAll<POIFeature>(
    `${capa.url}/query`,
    {
      where: '1=1',
      outFields: '*',
      returnGeometry: true,
      f: 'geojson',
      outSR: 4326,
    },
    {
      signal,
      pageSize: 2000,
    },
  );
}

export function obtenerNombrePOI(
  feature: POIFeature,
): string {

  const props = feature.properties ?? {};

  return String(
    props.nombre ||
    props.NOMBRE ||
    props.name ||
    props.NAME ||
    obtenerDireccionPOI(feature) ||
    'Sin nombre',
  );
}

export function obtenerDireccionPOI(
  feature: POIFeature,
): string {

  const props = feature.properties ?? {};

  const calle =
    props.direccion ||
    props.DIRECCION ||
    props.calle ||
    props.CALLE ||
    '';

  const numero =
    props.numero ??
    props.NUMERO ??
    '';

  return `${calle} ${numero}`.trim();
}
