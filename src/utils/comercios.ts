
import {
  booleanPointInPolygon,
  point,
} from '@turf/turf';

import type {
  Feature,
  Polygon,
} from 'geojson';

import type {
  ComercioFeature,
} from '../api/types';

import type {
  TablaIntermedia,
} from '../api/usos';

import {
  normalizarTexto,
  esActividadExcluida,
} from './text';

export interface Comercio {
  id: string;
  nombre: string;
  calle: string;
  numero: string;
  coordenadas: [number, number];
  actividades: string[];
  esCompetencia: boolean;
  conteoDias: number | null;
}

export function formatearAntiguedad(
  dias: number | null,
): string {
  if (!dias || dias <= 0) return 'N/D';

  const anios = Math.floor(dias / 365);
  const meses = Math.floor((dias % 365) / 30);
  const restantes = (dias % 365) % 30;

  const partes: string[] = [];

  if (anios > 0) {
    partes.push(
      `${anios} ${anios === 1 ? 'año' : 'años'}`,
    );
  }

  if (meses > 0) {
    partes.push(
      `${meses} ${meses === 1 ? 'mes' : 'meses'}`,
    );
  }

  if (!anios && !meses) {
    partes.push(
      `${restantes} ${restantes === 1 ? 'día' : 'días'}`,
    );
  }

  return partes.join(' ');
}

function coincide(
  a: string,
  b: string,
): boolean {
  if (!a || !b) return false;

  return (
    a === b ||
    a.includes(b) ||
    b.includes(a)
  );
}

export function esCompetenciaDirecta(
  actividad: string,
  usosPermitidos: string[],
  tabla: TablaIntermedia,
): boolean {
  const actividadNormalizada =
    normalizarTexto(actividad);

  const usosAsociados =
    tabla.actividadAUsos.get(
      actividadNormalizada,
    );

  // Primero utilizar la tabla intermedia.
  if (usosAsociados) {
    for (const uso of usosAsociados) {
      if (
        usosPermitidos.some((key) =>
          coincide(uso, key),
        )
      ) {
        return true;
      }
    }
  }

  // Conservar la comparación textual original.
  return usosPermitidos.some((key) =>
    coincide(actividadNormalizada, key),
  );
}

export function procesarComercios(
  features: ComercioFeature[],
  buffer: Feature<Polygon>,
  usosPermitidos: string[],
  tabla: TablaIntermedia,
): Comercio[] {

  interface ComercioTemporal {
    id: string;
    nombre: string;
    calle: string;
    numero: string;
    coordenadas: [number, number];
    actividades: Set<string>;
    dias: number[];
  }

  const agrupados =
    new Map<string, ComercioTemporal>();

  for (const feature of features) {
    if (feature.geometry?.type !== 'Point') {
      continue;
    }

    const coords = feature.geometry.coordinates;

    if (
      !booleanPointInPolygon(
        point(coords),
        buffer,
      )
    ) {
      continue;
    }

    const props = feature.properties;

    const id =
      props.comercio_id != null &&
      String(props.comercio_id).trim() !== ''
        ? String(props.comercio_id)
        : [
            props.nombre_fantasia,
            props.calle,
            props.numero,
          ].join('|');

    if (!agrupados.has(id)) {
      agrupados.set(id, {
        id,
        nombre:
          props.nombre_fantasia || 'Sin nombre',
        calle: props.calle || '',
        numero: String(props.numero ?? ''),
        coordenadas: [
          coords[0],
          coords[1],
        ],
        actividades: new Set<string>(),
        dias: [],
      });
    }

    const comercio = agrupados.get(id)!;

    const actividad =
      (props.desc_full ?? '').trim();

    if (
      actividad &&
      !esActividadExcluida(actividad)
    ) {
      comercio.actividades.add(actividad);
    }

    const dias = Number(props.conteo_dias_act);

    if (Number.isFinite(dias) && dias > 0) {
      comercio.dias.push(dias);
    }
  }

  return Array.from(agrupados.values()).map(
    (comercio) => {

      const actividades = Array.from(
        comercio.actividades,
      );

      const promedioDias = comercio.dias.length
        ? Math.round(
            comercio.dias.reduce(
              (total, dias) => total + dias,
              0,
            ) / comercio.dias.length,
          )
        : null;

      return {
        id: comercio.id,
        nombre: comercio.nombre,
        calle: comercio.calle,
        numero: comercio.numero,
        coordenadas: comercio.coordenadas,
        actividades,

        esCompetencia: actividades.some(
          (actividad) =>
            esCompetenciaDirecta(
              actividad,
              usosPermitidos,
              tabla,
            ),
        ),

        conteoDias: promedioDias,
      };
    },
  );
}

// ======================================
// AGRUPAR COMERCIOS POR UBICACIÓN
// ======================================

export interface GrupoComercios {
  id: string;
  coordenadas: [number, number];
  comercios: Comercio[];
  tieneCompetencia: boolean;
}

export function agruparPorUbicacion(
  comercios: Comercio[],
): GrupoComercios[] {

  const grupos =
    new Map<string, GrupoComercios>();

  for (const comercio of comercios) {

    const [lng, lat] = comercio.coordenadas;

    const key =
      `${lng.toFixed(5)},${lat.toFixed(5)}`;

    if (!grupos.has(key)) {
      grupos.set(key, {
        id: key,
        coordenadas: comercio.coordenadas,
        comercios: [],
        tieneCompetencia: false,
      });
    }

    const grupo = grupos.get(key)!;

    grupo.comercios.push(comercio);

    if (comercio.esCompetencia) {
      grupo.tieneCompetencia = true;
    }
  }

  return Array.from(grupos.values());
}

// ======================================
// ESTADÍSTICAS COMERCIALES
// ======================================

function promedioAntiguedad(
  comercios: Comercio[],
): number | null {

  const dias = comercios
    .map((comercio) => comercio.conteoDias)
    .filter(
      (valor): valor is number =>
        valor !== null && valor > 0,
    );

  if (!dias.length) return null;

  return Math.floor(
    dias.reduce((total, valor) => total + valor, 0)
    / dias.length,
  );
}

export function calcularEstadisticas(
  comercios: Comercio[],
) {

  const competencia = comercios.filter(
    (comercio) => comercio.esCompetencia,
  );

  return {
    total: comercios.length,

    competencia: competencia.length,

    otros:
      comercios.length - competencia.length,

    antiguedadPromedio:
      promedioAntiguedad(comercios),

    antiguedadCompetencia:
      promedioAntiguedad(competencia),
  };
}

// ======================================
// ESTADÍSTICAS POR ACTIVIDAD
// ======================================

export interface ActividadComercial {
  key: string;
  nombre: string;
  cantidad: number;
  tieneCompetencia: boolean;
  antiguedadPromedio: number | null;
}

export function contarActividades(
  comercios: Comercio[],
): ActividadComercial[] {

  const mapa = new Map<string, {
    key: string;
    nombre: string;
    cantidad: number;
    tieneCompetencia: boolean;
    sumaDias: number;
    cantidadConDias: number;
  }>();

  for (const comercio of comercios) {

    // Evitar duplicar una actividad normalizada
    // dentro de un mismo comercio.

    const actividadesProcesadas = new Set<string>();

    for (const actividad of comercio.actividades) {

      const key = normalizarTexto(actividad);

      if (!key || actividadesProcesadas.has(key)) {
        continue;
      }

      actividadesProcesadas.add(key);

      if (!mapa.has(key)) {
        mapa.set(key, {
          key,
          nombre: actividad,
          cantidad: 0,
          tieneCompetencia: false,
          sumaDias: 0,
          cantidadConDias: 0,
        });
      }

      const item = mapa.get(key)!;

      item.cantidad++;

      if (comercio.esCompetencia) {
        item.tieneCompetencia = true;
      }

      if (
        comercio.conteoDias !== null &&
        comercio.conteoDias > 0
      ) {
        item.sumaDias += comercio.conteoDias;
        item.cantidadConDias++;
      }
    }
  }

  return Array.from(mapa.values())
    .map((item) => ({
      key: item.key,
      nombre: item.nombre,
      cantidad: item.cantidad,
      tieneCompetencia: item.tieneCompetencia,
      antiguedadPromedio:
        item.cantidadConDias > 0
          ? Math.floor(
              item.sumaDias / item.cantidadConDias,
            )
          : null,
    }))
    .sort(
      (a, b) =>
        b.cantidad - a.cantidad ||
        a.nombre.localeCompare(b.nombre, 'es'),
    );
}

// ======================================
// FILTRADO LOCAL DE COMERCIOS
// ======================================

export function filtrarComercios(
  comercios: Comercio[],
  filtros: Set<string>,
): Comercio[] {

  if (!filtros.size) return comercios;

  return comercios.filter((comercio) =>
    comercio.actividades.some((actividad) =>
      filtros.has(normalizarTexto(actividad)),
    ),
  );
}
