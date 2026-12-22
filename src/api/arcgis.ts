import { REQUEST_TIMEOUT_MS } from '../config/constants';

/** Error de red, HTTP o devuelto por el propio servidor ArcGIS. */
export class ArcGisError extends Error {
  readonly code?: number;
  constructor(message: string, code?: number) {
    super(message);
    this.name = 'ArcGisError';
    this.code = code;
  }
}

export type QueryParams = Record<string, string | number | boolean | undefined>;

export interface RequestOptions {
  /** Para cancelar la consulta (por ejemplo al desmontar un componente). */
  signal?: AbortSignal;
  timeoutMs?: number;
}

export function esAbort(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}

/**
 * GET JSON con timeout y cancelación externa.
 * ArcGIS responde HTTP 200 con `{ error: {...} }` cuando falla una consulta: acá se convierte en excepción.
 */
export async function fetchJson<T>(url: string, opts: RequestOptions = {}): Promise<T> {
  const { signal, timeoutMs = REQUEST_TIMEOUT_MS } = opts;
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onExternalAbort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  signal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new ArcGisError(`Error HTTP ${res.status}`, res.status);

    const data: unknown = await res.json();
    if (data && typeof data === 'object' && 'error' in data) {
      const e = (data as { error: { message?: string; code?: number } }).error;
      throw new ArcGisError(e?.message || 'El servidor devolvió un error', e?.code);
    }
    return data as T;
  } catch (err) {
    if (timedOut) throw new ArcGisError(`Tiempo de espera agotado (${timeoutMs} ms)`);
    throw err;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onExternalAbort);
  }
}

export function buildQueryUrl(queryUrl: string, params: QueryParams): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined) qs.set(k, String(v));
  }
  return `${queryUrl}?${qs}`;
}

interface PageResponse<F> {
  features?: F[];
  exceededTransferLimit?: boolean;
  /** En f=geojson algunos servidores lo ponen dentro de properties. */
  properties?: { exceededTransferLimit?: boolean };
}

export interface QueryAllOptions extends RequestOptions {
  /** Registros pedidos por página; el servidor puede devolver menos (su maxRecordCount). */
  pageSize?: number;
  /** Tope de seguridad para no entrar en un bucle infinito. */
  maxPages?: number;
}

/**
 * Trae TODOS los registros de una consulta, paginando con resultOffset mientras el
 * servidor avise `exceededTransferLimit`. El código original hacía una sola llamada
 * y descartaba en silencio lo que superaba el límite del servidor.
 */
export async function queryAll<F>(
  queryUrl: string,
  params: QueryParams,
  { pageSize = 2000, maxPages = 50, ...req }: QueryAllOptions = {},
): Promise<F[]> {
  const all: F[] = [];
  let offset = 0;

  for (let page = 0; page < maxPages; page++) {
    const data = await fetchJson<PageResponse<F>>(
      buildQueryUrl(queryUrl, { ...params, resultOffset: offset, resultRecordCount: pageSize }),
      req,
    );
    const feats = data.features ?? [];
    all.push(...feats);

    const hayMas = data.exceededTransferLimit ?? data.properties?.exceededTransferLimit ?? false;
    if (!hayMas || feats.length === 0) break;
    offset += feats.length;
  }
  return all;
}
