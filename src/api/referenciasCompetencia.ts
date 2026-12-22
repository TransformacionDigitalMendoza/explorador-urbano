import { ENDPOINTS } from '../config/constants';
import { queryAll, type RequestOptions } from './arcgis';
import { escapeSql } from '../utils/text';
import type { Comercio } from '../utils/comercios';

/**
 * Servicios complementarios del mismo ArcGIS municipal. La consulta de
 * actividades existente se conserva: aquí se buscan solo identificadores
 * parcelarios, sin datos personales ni geometrías de comercio.
 */
const BASE = ENDPOINTS.zonificacion.replace(/\/Zonificaci[^/]*\/FeatureServer\/?$/i, '');
const COMERCIOS_PADRON = `${BASE}/Comercio_publico/FeatureServer/0/query`;
const CATASTRO_DOMICILIOS = `${BASE}/Catastro_p%C3%BAblico/FeatureServer/1/query`;
const LOTE = 60;

export interface ReferenciasCompetencia {
  porComercio: Map<string, Set<string>>;
  porDomicilio: Map<string, Set<string>>;
}

export const SIN_REFERENCIAS: ReferenciasCompetencia = {
  porComercio: new Map(),
  porDomicilio: new Map(),
};

export function normalizarPadron(valor: unknown): string {
  if (typeof valor !== 'string' && typeof valor !== 'number') return '';
  const str = String(valor).trim().toUpperCase();
  if (!str || /^(?:NULL|N\/A|S\/N|SIN PADRON|-)$/i.test(str)) return '';
  // Solo retirar ceros iniciales de identificadores que sean enteramente numéricos.
  if (/^\d+$/.test(str)) return str.replace(/^0+/, '');
  return str;
}

function altura(valor: unknown): number | null {
  if (typeof valor !== 'number' && typeof valor !== 'string') return null;
  const str = String(valor).trim();
  if (!/^\d+(?:\.0+)?$/.test(str)) return null;
  const n = Number(str);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

export function claveDomicilio(calle: unknown, numero: unknown): string {
  if (typeof calle !== 'string') return '';
  const n = altura(numero);
  if (n === null) return '';
  const nombre = calle.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .replace(/^(?:AVENIDA|AV|CALLE)\s+/, '')
    .trim();
  if (!nombre) return '';
  // Permite nomenclaturas municipales que ordenan apellido y nombre de forma distinta.
  return `${nombre.split(/\s+/).sort().join(' ')}|${n}`;
}

function agregar(mapa: Map<string, Set<string>>, clave: string, padron: unknown) {
  const normalizado = normalizarPadron(padron);
  if (!clave || !normalizado) return;
  let conjunto = mapa.get(clave);
  if (!conjunto) {
    conjunto = new Set();
    mapa.set(clave, conjunto);
  }
  conjunto.add(normalizado);
}

async function consultarPadrones(
  comercios: readonly Comercio[],
  req: RequestOptions,
): Promise<Map<string, Set<string>>> {
  const mapa = new Map<string, Set<string>>();
  const ids = [...new Set(comercios.map((c) => String(c.id).trim()).filter(Boolean))];
  for (let i = 0; i < ids.length; i += LOTE) {
    const lista = ids.slice(i, i + LOTE).map((id) => `'${escapeSql(id)}'`).join(',');
    const registros = await queryAll<{
      attributes?: { comercio_id?: unknown; padron_asociado?: unknown };
    }>(
      COMERCIOS_PADRON,
      {
        where: `comercio_id IN (${lista})`,
        outFields: 'comercio_id,padron_asociado',
        orderByFields: 'objectid ASC',
        returnGeometry: false,
        f: 'json',
      },
      { ...req, pageSize: 2000 },
    );
    for (const { attributes: a } of registros) {
      if (a?.comercio_id != null) agregar(mapa, String(a.comercio_id).trim(), a.padron_asociado);
    }
  }
  return mapa;
}

async function consultarDomicilios(
  comercios: readonly Comercio[],
  req: RequestOptions,
): Promise<Map<string, Set<string>>> {
  const mapa = new Map<string, Set<string>>();
  const claves = new Set(comercios.map((c) => claveDomicilio(c.calle, c.numero)).filter(Boolean));
  const numeros = [...new Set(comercios.map((c) => altura(c.numero)).filter((n): n is number => n !== null))];
  for (let i = 0; i < numeros.length; i += LOTE) {
    const lista = numeros.slice(i, i + LOTE).join(',');
    // Solo atributos: no depende del sistema de coordenadas propio de Catastro.
    // El filtro por calle se completa localmente para tolerar acentos y orden de nombres.
    const registros = await queryAll<{
      attributes?: { calle?: unknown; numero?: unknown; par_pad_mun_bd?: unknown };
    }>(
      CATASTRO_DOMICILIOS,
      {
        where: `numero IN (${lista})`,
        outFields: 'calle,numero,par_pad_mun_bd',
        orderByFields: 'objectid ASC',
        returnGeometry: false,
        f: 'json',
      },
      { ...req, pageSize: 2000 },
    );
    for (const { attributes: a } of registros) {
      if (!a) continue;
      const clave = claveDomicilio(a.calle, a.numero);
      if (claves.has(clave)) agregar(mapa, clave, a.par_pad_mun_bd);
    }
  }
  return mapa;
}

export async function fetchReferenciasCompetencia(
  comercios: readonly Comercio[],
  req: RequestOptions = {},
): Promise<ReferenciasCompetencia & { completo: boolean }> {
  const directos = comercios.filter((c) => c.esCompetencia);
  let porComercio = new Map<string, Set<string>>();
  let porDomicilio = new Map<string, Set<string>>();
  let completo = true;
  try {
    porComercio = await consultarPadrones(directos, req);
  } catch (err) {
    if (req.signal?.aborted) throw err;
    completo = false;
    console.warn('[Competencia] No se pudo obtener padron_asociado.', err);
  }

  // La consulta por domicilio solo se usa cuando no hay padrón asociado.
  const sinPadron = directos.filter((c) => !porComercio.has(String(c.id).trim()));
  if (sinPadron.some((c) => claveDomicilio(c.calle, c.numero))) {
    try {
      porDomicilio = await consultarDomicilios(sinPadron, req);
    } catch (err) {
      if (req.signal?.aborted) throw err;
      completo = false;
      console.warn('[Competencia] No se pudieron consultar los domicilios catastrales.', err);
    }
  }
  return { porComercio, porDomicilio, completo };
}
