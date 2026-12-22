import { ENDPOINTS, LAYERS } from '../config/constants';
import { esActividadExcluida, normalizarTexto } from '../utils/text';
import { queryAll, type RequestOptions } from './arcgis';

export interface Subrubro {
  /** Nombre tal como viene del servicio. */
  subrubro: string;
  tema: string;
  rubro: string;
  /** Nombre normalizado: es la clave de todos los índices. */
  key: string;
}

export interface CatalogoUsos {
  /** Actividades únicas, ordenadas alfabéticamente (es). */
  subrubros: Subrubro[];
  /** actividad (key) → zonas donde se permite */
  subrubroAZonas: Map<string, Set<string>>;
  /** zona → actividades (key) permitidas */
  zonaASubrubros: Map<string, Set<string>>;
  /** `${zona}|||${key}` → condición ("SI" o texto de la condición) */
  zonaSubrubroValor: Map<string, string>;
}

export const claveZonaSubrubro = (zona: string, key: string) => `${zona}|||${key}`;

interface UsoAttrs {
  zona?: string | null;
  subrubro?: string | null;
  tema?: string | null;
  rubro?: string | null;
  valor?: string | null;
}

/** Capa 3 de zonificación: qué actividades se permiten en cada zona. */
export async function fetchCatalogoUsos(req: RequestOptions = {}): Promise<CatalogoUsos> {
  const feats = await queryAll<{ attributes?: UsoAttrs }>(
    `${ENDPOINTS.zonificacion}/${LAYERS.usos}/query`,
    {
      where: '1=1',
      outFields: 'zona,subrubro,tema,rubro,valor',
      returnGeometry: false,
      f: 'json',
    },
    { ...req, pageSize: 10000 },
  );

  const subrubroAZonas = new Map<string, Set<string>>();
  const zonaASubrubros = new Map<string, Set<string>>();
  const zonaSubrubroValor = new Map<string, string>();
  const unicos = new Map<string, Subrubro>();

  for (const f of feats) {
    const a = f.attributes ?? {};
    const zona = (a.zona ?? '').trim();
    const tema = (a.tema ?? '').trim();
    const rubro = (a.rubro ?? '').trim();
    const valor = (a.valor ?? '').trim();
    const subrubro = (a.subrubro ?? '').trim() || tema || rubro;

    if (!zona || !subrubro) continue;
    if (esActividadExcluida(subrubro)) continue;

    const key = normalizarTexto(subrubro);

    if (!subrubroAZonas.has(key)) subrubroAZonas.set(key, new Set());
    subrubroAZonas.get(key)!.add(zona);

    if (!zonaASubrubros.has(zona)) zonaASubrubros.set(zona, new Set());
    zonaASubrubros.get(zona)!.add(key);

    // Si ya hay una condición y no es "SI", se conserva la condición (tiene prioridad).
    const vk = claveZonaSubrubro(zona, key);
    const previo = zonaSubrubroValor.get(vk);
    if (previo === undefined || previo.toUpperCase() === 'SI') {
      zonaSubrubroValor.set(vk, valor || 'SI');
    }

    if (!unicos.has(key)) unicos.set(key, { subrubro, tema, rubro, key });
  }

  const subrubros = [...unicos.values()].sort((a, b) => a.subrubro.localeCompare(b.subrubro, 'es'));
  return { subrubros, subrubroAZonas, zonaASubrubros, zonaSubrubroValor };
}

export interface TablaIntermedia {
  /** actividad (key) → usos de suelo asociados (key) */
  actividadAUsos: Map<string, Set<string>>;
  /** uso de suelo (key) → actividades (key) */
  usoAActividades: Map<string, Set<string>>;
}

/** Relación entre actividades comerciales y usos de suelo (Ordenanza 4114). */
export async function fetchTablaIntermedia(req: RequestOptions = {}): Promise<TablaIntermedia> {
  const feats = await queryAll<{
    attributes?: { subrubro?: string | null; usos__subrubro__ordenanza_4114_?: string | null };
  }>(
    ENDPOINTS.tablaIntermedia,
    {
      where: '1=1',
      outFields: 'subrubro,usos__subrubro__ordenanza_4114_',
      returnGeometry: false,
      f: 'json',
    },
    { ...req, pageSize: 10000 },
  );

  const actividadAUsos = new Map<string, Set<string>>();
  const usoAActividades = new Map<string, Set<string>>();

  for (const f of feats) {
    const a = f.attributes ?? {};
    const actividad = (a.subrubro ?? '').trim();
    const usosStr = a.usos__subrubro__ordenanza_4114_;
    if (!actividad || esActividadExcluida(actividad)) continue;

    const actividadNorm = normalizarTexto(actividad);
    const usosSet = new Set<string>();

    if (typeof usosStr === 'string' && usosStr) {
      for (const parte of usosStr.split(/[|[\]]/)) {
        const uso = parte.replace(/[[\]'"]/g, '').trim();
        if (uso.length > 2 && uso !== 'Sin clasificar' && uso !== 'NO EXISTE EL USO') {
          const usoNorm = normalizarTexto(uso);
          usosSet.add(usoNorm);
          if (!usoAActividades.has(usoNorm)) usoAActividades.set(usoNorm, new Set());
          usoAActividades.get(usoNorm)!.add(actividadNorm);
        }
      }
    }
    if (usosSet.size > 0) actividadAUsos.set(actividadNorm, usosSet);
  }

  return { actividadAUsos, usoAActividades };
}
