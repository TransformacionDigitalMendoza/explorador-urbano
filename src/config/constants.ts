/** Configuración migrada desde pruebas.js. MapLibre usa [lng, lat] (Leaflet usaba [lat, lng]). */

const BASE = 'https://webgis.ciudaddemendoza.gob.ar/server/rest/services';

export const ENDPOINTS = {
  zonificacion: `${BASE}/Zonificaci%C3%B3n_de_suelo_Ind_urbanos/FeatureServer`,
  comercios: `${BASE}/Industria_y_Comercio_p%C3%BAblico/FeatureServer/37/query`,
  tablaIntermedia: `${BASE}/Tabla_intermedia_Usos_Suelo_Comercio/FeatureServer/0/query`,
  demarcacion: `${BASE}/Demarcaci%C3%B3n_y_Divisiones/FeatureServer/2/query`,
  catastro: `${BASE}/Catastro_p%C3%BAblico/FeatureServer/6`,
} as const;

/** Sub-capas del servicio de zonificación. */
export const LAYERS = {
  parcelas: 0,
  zonas: 1,
  indicadores: 2,
  usos: 3,
} as const;

export const MAP_CENTER: [number, number] = [-68.845, -32.889]; // [lng, lat]
export const MAP_ZOOM = 13;
export const MAP_MIN_ZOOM = 12;
export const MAP_MAX_ZOOM = 19;

/** Límites de navegación: [[oeste, sur], [este, norte]]. */
export const MAP_BOUNDS: [[number, number], [number, number]] = [
  [-68.95, -32.95],
  [-68.75, -32.82],
];

export const DEFAULT_BUFFER_METERS = 200;
export const REQUEST_TIMEOUT_MS = 30_000;
export const MAX_RECORDS_PER_REQUEST = 10_000;

/** Inclinación del mapa en modo 3D / plano. */
export const PITCH_3D = 45;
export const PITCH_FLAT = 0;
