import type { Feature, FeatureCollection, Point, Polygon, MultiPolygon } from 'geojson';

export type PolygonGeometry = Polygon | MultiPolygon;

export interface ZonaProps {
  objectid: number;
  nombre_zon: string;
}
export type ZonaFeature = Feature<PolygonGeometry, ZonaProps>;

/** Los campos de parcela se irán tipando a medida que se usen (Paso 4). */
export interface ParcelaProps {
  objectid?: number;
  OBJECTID?: number;
  nombre_zon?: string;
  superficie?: number | string;
  calle?: string;
  numero?: string | number;
  [campo: string]: unknown;
}
export type ParcelaFeature = Feature<PolygonGeometry, ParcelaProps>;

/** Fila de la capa de indicadores urbanos: los campos dependen del servicio. */
export type IndicadorUrbano = Record<string, string | number | null>;

export interface ComercioProps {
  nombre_fantasia?: string | null;
  calle?: string | null;
  numero?: string | number | null;
  desc_full?: string | null;
  comercio_id?: string | number | null;
  conteo_dias_act?: string | number | null;
}
export type ComercioFeature = Feature<Point, ComercioProps>;

export type { FeatureCollection };
