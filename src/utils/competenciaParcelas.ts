import { bbox, booleanPointInPolygon, centerOfMass, point, pointOnFeature } from '@turf/turf';
import type { FeatureCollection, Point } from 'geojson';
import type { ParcelaFeature, PolygonGeometry } from '../api/types';
import type { Comercio } from './comercios';
import {
  claveDomicilio,
  normalizarPadron,
  SIN_REFERENCIAS,
  type ReferenciasCompetencia,
} from '../api/referenciasCompetencia';

export type Coordenadas = [number, number];
type Limites = [number, number, number, number];

interface ParcelaIndexada {
  id: string;
  feature: ParcelaFeature;
  limites: Limites;
  centro: Coordenadas | null;
}

type Metodo = 'padron' | 'domicilio' | 'espacial';

export interface GrupoComercioMapa {
  id: string;
  coordenadas: Coordenadas;
  comercios: Comercio[];
  tieneCompetencia: boolean;
  metodos: Set<Metodo>;
  // Solo hay parcela cuando existe una asociación no ambigua.
  parcela: ParcelaFeature | null;
}

interface PropsPunto {
  id: string;
  cantidad: number;
  competencia: boolean;
  parcelaConfirmada: boolean;
  color: string;
  borde: string;
  radio: number;
  grosorBorde: number;
  orden: number;
}

interface PropsParcela {
  id: string;
  cantidad: number;
  padron: string;
}

function coordenadasValidas(valor: number[]): valor is Coordenadas {
  return valor.length >= 2 &&
    Number.isFinite(valor[0]) && Number.isFinite(valor[1]) &&
    valor[0] >= -180 && valor[0] <= 180 &&
    valor[1] >= -90 && valor[1] <= 90;
}

function dentro(coords: Coordenadas, parcela: ParcelaFeature, estricto: boolean) {
  try {
    return booleanPointInPolygon(point(coords), parcela, {
      ignoreBoundary: estricto,
    });
  } catch {
    return false;
  }
}

function idParcela(feature: ParcelaFeature): string {
  const id = feature.properties?.objectid ??
    feature.properties?.OBJECTID ?? feature.id;
  // La geometría sirve de clave solo si el servicio no devuelve un id estable.
  return id != null ? `oid:${id}` : `geom:${JSON.stringify(feature.geometry)}`;
}

export function padronParcela(parcela: ParcelaFeature | null): string {
  if (!parcela) return '';
  const p = parcela.properties ?? {};
  return String(p.par_pad_mu ?? p.PAR_PAD_MU ?? p.par_nomenc ?? p.PAR_NOMENC ?? '');
}

/**
 * Centro de masa cuando pertenece al interior. En polígonos cóncavos o
 * con huecos, buscar un punto interior mediante segmentos horizontales.
 * Nunca colocar un marcador confirmado fuera de la parcela.
 */
function centroInterior(parcel: ParcelaIndexada): Coordenadas | null {
  if (parcel.centro) return parcel.centro;
  const feature = parcel.feature;

  try {
    const c = centerOfMass(feature).geometry.coordinates;
    if (coordenadasValidas(c) && dentro([c[0], c[1]], feature, true)) {
      return parcel.centro = [c[0], c[1]];
    }
  } catch {
    // Algunas geometrías irregulares no admiten centro de masa.
  }

  const partes = feature.geometry.type === 'Polygon'
    ? [feature.geometry.coordinates]
    : feature.geometry.coordinates;

  let mejor: Coordenadas | null = null;
  let anchoMax = 0;

  for (const rings of partes) {
    if (!rings.length || !rings[0].length) continue;
    let sur = Infinity;
    let norte = -Infinity;
    for (const pos of rings[0]) {
      sur = Math.min(sur, pos[1]);
      norte = Math.max(norte, pos[1]);
    }
    if (!Number.isFinite(sur) || norte <= sur) continue;

    // No se cortan anillos ni se dan por válidos huecos internos.
    for (const fraccion of [0.5, 0.25, 0.75, 0.125, 0.375, 0.625, 0.875]) {
      const y = sur + (norte - sur) * fraccion;
      const xs: number[] = [];
      for (const ring of rings) {
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i];
          const b = ring[(i + 1) % ring.length];
          if ((a[1] > y) === (b[1] > y)) continue;
          xs.push(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]));
        }
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const ancho = xs[i + 1] - xs[i];
        const candidato: Coordenadas = [(xs[i] + xs[i + 1]) / 2, y];
        if (ancho > anchoMax && dentro(candidato, feature, true)) {
          mejor = candidato;
          anchoMax = ancho;
        }
      }
    }
  }

  if (mejor) return parcel.centro = mejor;

  try {
    const c = pointOnFeature(feature).geometry.coordinates;
    if (coordenadasValidas(c) && dentro([c[0], c[1]], feature, true)) {
      return parcel.centro = [c[0], c[1]];
    }
  } catch {
    // Si no hay centro verificable, no se mueve el comercio.
  }

  return null;
}

function indexar(parcelas: readonly ParcelaFeature[]): ParcelaIndexada[] {
  const indice = new Map<string, ParcelaIndexada>();
  for (const feature of parcelas) {
    if (feature.geometry?.type !== 'Polygon' && feature.geometry?.type !== 'MultiPolygon') continue;
    try {
      const limites = bbox(feature, { recompute: true });
      if (limites.length !== 4 || !limites.every(Number.isFinite)) continue;
      const id = idParcela(feature);
      if (!indice.has(id)) {
        indice.set(id, { id, feature, limites: limites as Limites, centro: null });
      }
    } catch {
      // Ignorar únicamente la geometría inválida.
    }
  }
  return [...indice.values()];
}

/**
 * Asociación espacial inequívoca por el punto original del comercio.
 * Si existen varias parcelas candidatas, no se adivina la correspondiente.
 * Un único interior prevalece sobre un contacto con el límite.
 */
function encontrarParcela(
  coords: Coordenadas,
  indice: ParcelaIndexada[],
): ParcelaIndexada | null {
  const [x, y] = coords;
  const interiores: ParcelaIndexada[] = [];
  const bordes: ParcelaIndexada[] = [];

  for (const parcela of indice) {
    const [w, s, e, n] = parcela.limites;
    if (x < w || x > e || y < s || y > n) continue;
    if (dentro(coords, parcela.feature, true)) {
      interiores.push(parcela);
      if (interiores.length > 1) return null;
    } else if (dentro(coords, parcela.feature, false)) {
      bordes.push(parcela);
    }
  }

  if (interiores.length === 1) return interiores[0];
  return bordes.length === 1 ? bordes[0] : null;
}

/**
 * Agrupación exclusiva para la representación del mapa.
 * No modifica coordenadas originales, clasificación, filtros, estadísticas
 * ni la agrupación del contexto que puedan utilizar otros componentes.
 */
function seleccionPorReferencia(
  comercio: Comercio,
  indice: ParcelaIndexada[],
  porPadron: Map<string, ParcelaIndexada[]>,
  referencias: ReferenciasCompetencia,
): { parcela: ParcelaIndexada; metodo: Metodo } | null {
  const asociado = referencias.porComercio.get(String(comercio.id).trim());
  const domicilio = referencias.porDomicilio.get(claveDomicilio(comercio.calle, comercio.numero));

  // Si hay una referencia administrativa o de domicilio, no reemplazar una
  // asociación conflictiva por un polígono que simplemente esté cerca.
  const vinculo = asociado?.size ? asociado : domicilio?.size ? domicilio : null;
  if (vinculo) {
    if (vinculo.size !== 1) return null;
    const valor = vinculo.values().next().value;
    const parcelas = valor ? porPadron.get(valor) : undefined;
    if (parcelas?.length !== 1) return null;
    return { parcela: parcelas[0], metodo: asociado?.size ? 'padron' : 'domicilio' };
  }

  const parcela = encontrarParcela(comercio.coordenadas, indice);
  return parcela ? { parcela, metodo: 'espacial' } : null;
}

export function agruparComerciosEnParcelas(
  comercios: readonly Comercio[],
  parcelas: readonly ParcelaFeature[],
  referencias: ReferenciasCompetencia = SIN_REFERENCIAS,
): GrupoComercioMapa[] {
  const indice = indexar(parcelas);
  const porPadron = new Map<string, ParcelaIndexada[]>();
  for (const entrada of indice) {
    const props = entrada.feature.properties;
    const padron = normalizarPadron(props?.par_pad_mu ?? props?.PAR_PAD_MU);
    if (!padron) continue;
    const lista = porPadron.get(padron) ?? [];
    lista.push(entrada);
    porPadron.set(padron, lista);
  }
  const grupos = new Map<string, GrupoComercioMapa>();

  for (const comercio of comercios) {
    const original = comercio.coordenadas;
    if (!coordenadasValidas(original)) continue;
    const candidata = comercio.esCompetencia
      ? seleccionPorReferencia(comercio, indice, porPadron, referencias)
      : null;
    const centro = candidata ? centroInterior(candidata.parcela) : null;
    const asociada = candidata && centro ? candidata.parcela : null;

    const ubicacion = `${original[0].toFixed(5)},${original[1].toFixed(5)}`;
    const id = asociada
      ? `competencia-parcela:${asociada.id}`
      : `${comercio.esCompetencia ? 'competencia-sin-parcela' : 'otros'}:${ubicacion}`;

    let grupo = grupos.get(id);
    if (!grupo) {
      grupo = {
        id,
        coordenadas: asociada && centro ? centro : original,
        comercios: [],
        tieneCompetencia: comercio.esCompetencia,
        metodos: new Set(),
        parcela: asociada?.feature ?? null,
      };
      grupos.set(id, grupo);
    }
    grupo.comercios.push(comercio);
    if (asociada && candidata) grupo.metodos.add(candidata.metodo);
  }
  return [...grupos.values()];
}

export function puntosComercios(
  grupos: readonly GrupoComercioMapa[],
): FeatureCollection<Point, PropsPunto> {
  return {
    type: 'FeatureCollection',
    features: grupos.map((grupo) => {
      const competencia = grupo.tieneCompetencia;
      const confirmada = competencia && Boolean(grupo.parcela);
      const multiple = grupo.comercios.length > 1;

      return {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: grupo.coordenadas },
        properties: {
          id: grupo.id,
          cantidad: grupo.comercios.length,
          competencia,
          parcelaConfirmada: confirmada,
          // Verde pleno solo si existe una asociación identificable. Sin coincidencia,
          // un anillo verde indica que la ubicación sigue siendo la original.
          color: confirmada ? '#16a34a' : competencia ? '#ffffff' : '#64748b',
          borde: confirmada ? '#ffffff' : competencia ? '#16a34a' : '#ffffff',
          radio: confirmada ? (multiple ? 10 : 8) : competencia ? 7 : (multiple ? 6 : 4.5),
          grosorBorde: competencia ? 2.4 : 1.3,
          orden: confirmada ? 2 : competencia ? 1 : 0,
        },
      };
    }),
  };
}

export function parcelasComercios(
  grupos: readonly GrupoComercioMapa[],
): FeatureCollection<PolygonGeometry, PropsParcela> {
  return {
    type: 'FeatureCollection',
    features: grupos.flatMap((grupo) => {
      if (!grupo.tieneCompetencia || !grupo.parcela) return [];
      return [{
        type: 'Feature' as const,
        geometry: grupo.parcela.geometry,
        properties: {
          id: grupo.id,
          cantidad: grupo.comercios.length,
          padron: padronParcela(grupo.parcela),
        },
      }];
    }),
  };
}
