import { area, bbox, buffer, distance, feature, featureCollection, intersect } from '@turf/turf';
import type { Feature, FeatureCollection, Polygon, MultiPolygon } from 'geojson';
import type { IndicadorUrbano, ParcelaFeature } from '../api/types';

type Poligono = Feature<Polygon | MultiPolygon>;
type Tipo = 'lote' | 'fos-min' | 'fos-max' | 'retiros' | 'retiro-frontal' | 'retiro-lateral' | 'retiro-posterior' | 'basamento' | 'altura';
export type Pieza = Feature<Polygon | MultiPolygon, {
  tipo: Tipo; base: number; altura: number;
}>;
export interface ModeloVolumetrico {
  datos: FeatureCollection<Polygon | MultiPolygon, Pieza['properties']>;
  superficie: number;
  fosMin: number | null;
  fosMax: number | null;
  areaMin: number | null;
  areaMax: number | null;
  altura: number | null;
  basamento: number | null;
  retiros: { nombre: string; original: string; metros: number | null; porcentaje: boolean; aplicado: number | null; dibujado: boolean }[];
  retiroUniforme: number | null;
  tieneHuellaRetiro: boolean;
  alturaSinRetiros: boolean;
  avisos: string[];
}

export function leerFos(v: unknown): number | null {
  const s = String(v ?? '').trim().replace(',', '.');
  if (!/^\d+(?:\.\d+)?\s*%?$/.test(s)) return null;
  const n = Number(s.replace('%', '').trim()) / (s.endsWith('%') ? 100 : 1);
  return n >= 0 && n <= 1 ? n : null;
}

export function leerMetros(v: unknown): number | null {
  const s = String(v ?? '').trim().toLowerCase().replace(',', '.');
  if (!/^\d+(?:\.\d+)?\s*(?:m|mts?\.?|metros?)?$/.test(s)) return null;
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

function leerRetiro(v: unknown, altura: number | null) {
  const original = String(v ?? '').trim();
  const m = original.toLowerCase().replace(',', '.').match(/^(\d+(?:\.\d+)?)\s*%\s*(?:de\s+(?:la\s+)?)?(?:h|altura)$/);
  return {
    original,
    porcentaje: Boolean(m),
    metros: m ? (altura === null ? null : Number(m[1]) * altura / 100) : leerMetros(v),
  };
}

// Erosión interior en metros. Intersección final para no salir del perímetro.
function inset(lote: Poligono, metros: number): Poligono | null {
  if (metros === 0) return lote;
  try {
    const reducido = buffer(lote, -metros, { units: 'meters', steps: 8 });
    if (!reducido) return null;
    return intersect(featureCollection([lote, reducido]));
  } catch {
    return null;
  }
}

// Busca una huella interior con área aproximadamente igual (sin superar el FOS).
function huellaFos(lote: Poligono, fos: number | null, total: number): Poligono | null {
  if (fos === null || fos <= 0) return null;
  if (fos === 1) return lote;
  const [w, s, e, n] = bbox(lote);
  let inf = 0;
  let sup = distance([w, s], [e, n], { units: 'meters' });
  const objetivo = total * fos;
  let mejor: Poligono | null = null;
  for (let i = 0; i < 22; i++) {
    const medio = (inf + sup) / 2;
    const candidato = inset(lote, medio);
    const a = candidato ? area(candidato) : 0;
    if (a > objetivo) inf = medio;
    else {
      sup = medio;
      if (candidato && a > 0) mejor = candidato;
    }
  }
  return mejor;
}

export function crearVolumetria(parcela: ParcelaFeature, indicador: IndicadorUrbano): ModeloVolumetrico | null {
  try {
    const lote: Poligono = feature(parcela.geometry);
    const superficie = area(lote);
    if (!Number.isFinite(superficie) || superficie <= 0) return null;
    const fosMin = leerFos(indicador.fos_min);
    const fosMax = leerFos(indicador.fos_max);
    const altura = leerMetros(indicador.altura_max);
    const basamento = leerMetros(indicador.basamento);
    const avisos: string[] = [];
    const minimo = huellaFos(lote, fosMin, superficie);
    const maximo = huellaFos(lote, fosMax, superficie);
    const retiros = [
      ['Frontal', indicador.retiro_frontal_torre],
      ['Lateral', indicador.retiro_lateral_min_3m],
      ['Posterior', indicador.retiro_posterior_min_6m],
      ['Entre torres', indicador.separacion_entre_torres_min_4m],
    ].map(([nombre, valor]) => {
      const r = leerRetiro(valor, altura);
      return {
        nombre: String(nombre), ...r,
        aplicado: r.metros === null || nombre === 'Entre torres' ? null :
          Math.max(r.metros, nombre === 'Lateral' ? 3 : nombre === 'Posterior' ? 6 : 0),
        dibujado: false,
      };
    })
      .filter(r => r.original !== '');
    // No aplica la separación entre torres al modelo de una sola torre.
    // Los nombres de los campos incluyen mínimos: no asumir que valen para
    // toda zona si el dato es vacío. Aplicarlos solo al retiro numérico presente.
    const perimetrales = retiros.filter(r => r.nombre !== 'Entre torres');
    const efectivos = perimetrales.map(r => r.aplicado);
    const retiroUniforme = perimetrales.length === 3 && efectivos.every(v => v !== null)
      ? Math.max(...efectivos.map(v => v ?? 0)) : null;
    const retiro = retiroUniforme !== null ? inset(lote, retiroUniforme) : null;
    const piezas: Pieza[] = [];
    function agregar(p: Poligono | null, tipo: Tipo, base = 0, h = 0) {
      if (p) piezas.push(feature(p.geometry, { tipo, base, altura: h }));
    }
    agregar(lote, 'lote');
    agregar(minimo, 'fos-min');
    agregar(maximo, 'fos-max');
    if (retiroUniforme !== null && retiroUniforme > 0) agregar(retiro, 'retiros');
    for (const r of perimetrales) {
      if (r.aplicado === null || r.aplicado <= 0) continue;
      const contorno = r.aplicado === retiroUniforme ? retiro : inset(lote, r.aplicado);
      r.dibujado = Boolean(contorno);
      const tipo = r.nombre === 'Frontal' ? 'retiro-frontal' :
        r.nombre === 'Lateral' ? 'retiro-lateral' : 'retiro-posterior';
      agregar(contorno, tipo);
    }
    if (fosMin !== null && fosMax !== null && fosMin > fosMax) {
      avisos.push('El FOS mínimo supera al máximo en el registro. Revisá los datos originales.');
    }
    const baseValida = basamento !== null && basamento > 0 && (altura === null || basamento <= altura);
    if (basamento !== null && altura !== null && basamento > altura) {
      avisos.push('El basamento supera la altura máxima; no se extruye el basamento.');
    }
    const alturaBase = baseValida && maximo ? (basamento ?? 0) : 0;
    if (alturaBase > 0 && maximo) agregar(maximo, 'basamento', 0, alturaBase);
    let alturaSinRetiros = false;
    if (altura !== null && altura > 0 && altura > alturaBase) {
      // A falta de frente identificado, se adopta el mayor retiro en todo
      // el contorno. Si no queda huella, se muestra altura de referencia
      // sobre el FOS máximo (no se presenta como torre edificable).
      let torre: Poligono | null = null;
      if (retiro && maximo) torre = intersect(featureCollection([retiro, maximo]));
      alturaSinRetiros = !torre;
      agregar(torre ?? maximo ?? lote, 'altura', maximo ? alturaBase : 0, altura);
      if (alturaSinRetiros) avisos.push('Altura de referencia sin aplicar retiros. No representa una torre edificable.');
    }
    if (!maximo) avisos.push('No hay huella FOS máxima positiva interpretable; no se dibuja un basamento.');
    if (altura === null) avisos.push('Altura máxima no numérica: consultá el valor original.');
    if (retiroUniforme !== null && !retiro) avisos.push('El mayor retiro aplicado a todo el perímetro no deja una huella interior.');
    if (retiroUniforme === null && perimetrales.length) avisos.push('No se pudieron interpretar los tres retiros perimetrales.');
    return {
      datos: featureCollection(piezas), superficie, fosMin, fosMax,
      areaMin: minimo ? area(minimo) : fosMin === 0 ? 0 : null,
      areaMax: maximo ? area(maximo) : fosMax === 0 ? 0 : null,
      altura, basamento, retiros, retiroUniforme, tieneHuellaRetiro: Boolean(retiro),
      alturaSinRetiros, avisos,
    };
  } catch {
    return null;
  }
}
