import { ACTIVIDADES_EXCLUIDAS } from '../config/actividadesExcluidas';

/** Minúsculas, sin tildes ni signos, espacios colapsados. Misma lógica que el original. */
export function normalizarTexto(s: unknown): string {
  return String(s ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function esActividadExcluida(nombre: string | null | undefined): boolean {
  if (!nombre) return false;
  return ACTIVIDADES_EXCLUIDAS.has(nombre.trim().toUpperCase());
}

/** Escapa comillas simples para usar un valor dentro de un `where` SQL de ArcGIS. */
export function escapeSql(valor: string): string {
  return valor.replace(/'/g, "''");
}
