
const BASE =
  'https://webgis.ciudaddemendoza.gob.ar/server/rest/services';

const SOCIEDAD =
  `${BASE}/Sociedad_público/FeatureServer`;

const MOVILIDAD =
  `${BASE}/Uso_público_Movilidad_Urbana_y_Transporte/FeatureServer`;

export interface CapaPOI {
  id: string;
  nombre: string;
  url: string;
  icono: string;
  color: string;
  tipo?: 'linea';
}

export const CAPAS_POI: CapaPOI[] = [
  {
    id: 'correo',
    nombre: 'Correo',
    url: `${SOCIEDAD}/43`,
    icono: '📬',
    color: '#3b82f6',
  },
  {
    id: 'alojamiento',
    nombre: 'Alojamiento',
    url: `${SOCIEDAD}/39`,
    icono: '🏨',
    color: '#8b5cf6',
  },
  {
    id: 'bomberos',
    nombre: 'Cuartel de Bomberos',
    url: `${SOCIEDAD}/26`,
    icono: '🚒',
    color: '#ef4444',
  },
  {
    id: 'canchas',
    nombre: 'Canchas Deportivas',
    url: `${SOCIEDAD}/22`,
    icono: '⚽',
    color: '#10b981',
  },
  {
    id: 'gimnasios',
    nombre: 'Gimnasios Privados',
    url: `${SOCIEDAD}/21`,
    icono: '💪',
    color: '#f59e0b',
  },
  {
    id: 'natacion',
    nombre: 'Centros de natación',
    url: `${SOCIEDAD}/20`,
    icono: '🏊',
    color: '#06b6d4',
  },
  {
    id: 'hospitales',
    nombre: 'Hospitales',
    url: `${SOCIEDAD}/4`,
    icono: '🏥',
    color: '#ef4444',
  },
  {
    id: 'formacion-superior',
    nombre: 'Inst. Formación Superior',
    url: `${SOCIEDAD}/15`,
    icono: '🎓',
    color: '#8b5cf6',
  },
  {
    id: 'educacion',
    nombre: 'Establec. Educativos',
    url: `${SOCIEDAD}/14`,
    icono: '📚',
    color: '#3b82f6',
  },
  {
    id: 'universidades',
    nombre: 'Universidades',
    url: `${SOCIEDAD}/16`,
    icono: '🏛️',
    color: '#6366f1',
  },
  {
    id: 'ciclovias',
    nombre: 'Red de Ciclovías',
    url: `${MOVILIDAD}/4`,
    icono: '🚲',
    color: '#10b981',
    tipo: 'linea',
  },
  {
    id: 'taxis',
    nombre: 'Parada de Taxis',
    url: `${MOVILIDAD}/19`,
    icono: '🚕',
    color: '#f59e0b',
  },
  {
    id: 'estacionamientos',
    nombre: 'Playas de Estacionamiento',
    url: `${MOVILIDAD}/25`,
    icono: '🅿️',
    color: '#3b82f6',
  },
  {
    id: 'estacionamiento-medido',
    nombre: 'Estacionamiento Medido',
    url: `${MOVILIDAD}/26`,
    icono: '⏱️',
    color: '#8b5cf6',
  },
];
