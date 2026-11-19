/**
 * Respuesta de `GET /permisos/:kous/:koop` (contrato SUPUESTO; todo el mapeo vive aquí para ajustarlo cuando se conozca la real).
 * Se acepta un booleano / 1 / 'S', un objeto con una bandera (`permiso`, `autorizado`, `activo`…) o un arreglo de filas
 * (propiedad `permisos`/`permiso` o la primera que sea arreglo): una fila con ese `KOOP` = autorizado, salvo que su bandera diga que no.
 * Arreglo vacío, sin filas o valor desconocido = sin permiso.
 */
type Row = Record<string, unknown>;

const YES = new Set(['true', '1', 's', 'si', 'sí', 'y', 'yes']);
const NO = new Set(['false', '0', 'n', 'no', '']);
const FLAGS = ['permiso', 'autorizado', 'activo', 'permitido', 'acceso', 'tiene', 'habilitado'];

/** true / false si el valor es una bandera reconocible; undefined si no lo es. */
function flag(v: unknown): boolean | undefined {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (typeof v === 'string') { const t = v.trim().toLowerCase(); if (YES.has(t)) return true; if (NO.has(t)) return false; }
  return undefined;
}

function fromRow(r: Row): boolean {
  const lower = new Map(Object.entries(r).map(([k, v]) => [k.toLowerCase(), v]));
  for (const k of FLAGS) { const f = flag(lower.get(k)); if (f !== undefined) return f; }
  return true; // la fila existe: el permiso está otorgado
}

export function mapPermiso(data: unknown, koop?: string): boolean {
  const direct = flag(data);
  if (direct !== undefined) return direct;
  let rows: unknown = data;
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const d = data as Row;
    rows = d.permisos ?? d.permiso ?? Object.values(d).find(Array.isArray);
    if (rows === undefined) return fromRow(d);
    const f = flag(rows); if (f !== undefined) return f;
  }
  if (!Array.isArray(rows)) return false;
  const mine = rows.filter((r): r is Row => !!r && typeof r === 'object').filter((r) => {
    const k = Object.entries(r).find(([key]) => key.toLowerCase() === 'koop')?.[1];
    return !koop || k === undefined || String(k).trim().toUpperCase() === koop.toUpperCase();
  });
  return mine.some(fromRow);
}
