/**
 * Respuesta real de `GET /bodegas/`: `{ bodegas: [{ KOSU, KOBO, NOKOBO }] }` (todas las bodegas del sistema; el nombre viene con espacios de relleno).
 * El código que identifica una bodega en el POS es «KOSU/KOBO».
 */
export interface Bodega { kosu: string; kobo: string; name: string; code: string }

type Row = Record<string, unknown>;
const text = (v: unknown) => (v == null ? '' : String(v).trim());
export const bodegaCode = (kosu: string, kobo: string) => `${kosu}/${kobo}`;

export function mapBodega(raw: Row): Bodega | null {
  const get = (k: string) => text(Object.entries(raw).find(([key]) => key.toLowerCase() === k)?.[1]);
  const kosu = get('kosu'); const kobo = get('kobo');
  if (!kosu || !kobo) return null;
  return { kosu, kobo, name: get('nokobo') || get('nombre') || `Bodega ${kobo}`, code: bodegaCode(kosu, kobo) };
}

/** Quita duplicados y descarta filas sin KOSU/KOBO; conserva el orden del servidor. */
export function mapBodegas(rows: Row[]): Bodega[] {
  const seen = new Set<string>();
  return rows.map(mapBodega).filter((b): b is Bodega => !!b && !seen.has(b.code) && !!seen.add(b.code));
}
