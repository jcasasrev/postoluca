/**
 * Guías de traslado hacia una sucursal.
 * `GET /guias-traslado/:suendo` → `{ guias: [{ IDMAEEDO, NumDocumento, Piezas, Partidas }] }`
 * `GET /detalle-guia/:idmaeedo` → `{ detalleGuia: [{ IDMAEEDO, IDMAEDDO, Codigo, Descripcion, Cantidad, Unidad }] }`
 */
/** `fecha` es solo día (`YYYY-MM-DD`, sin zona horaria; `''` si no viene). */
export interface GuiaTraslado { idmaeedo: number; folio: string; fecha: string; /** Sucursal (KOSU) que surtió la guía. */ sucursal: string; /** Código del funcionario que la elaboró. */ elaboro: string; piezas: number; partidas: number }
export interface GuiaLinea { idmaeddo: number; codigo: string; descripcion: string; cantidad: number; unidad: string }

type Row = Record<string, unknown>;
const text = (v: unknown) => (v == null ? '' : String(v).trim());
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const field = (raw: Row, k: string) => Object.entries(raw).find(([key]) => key.toLowerCase() === k)?.[1];

export function mapGuia(raw: Row): GuiaTraslado | null {
  const id = num(field(raw, 'idmaeedo'));
  if (!id) return null;
  const fecha = /^\d{4}-\d{2}-\d{2}/.exec(text(field(raw, 'fecha')))?.[0] ?? '';
  return { idmaeedo: id, folio: text(field(raw, 'numdocumento')) || String(id), fecha, sucursal: text(field(raw, 'sucursal')), elaboro: text(field(raw, 'elaboro')), piezas: num(field(raw, 'piezas')), partidas: num(field(raw, 'partidas')) };
}

export function mapGuias(rows: Row[]): GuiaTraslado[] {
  const seen = new Set<number>();
  return rows.map(mapGuia).filter((g): g is GuiaTraslado => !!g && !seen.has(g.idmaeedo) && !!seen.add(g.idmaeedo))
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || a.folio.localeCompare(b.folio)); // más recientes primero
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
/** `2026-11-17` → `17 nov 2026` (sin pasar por Date: evita correr el día por la zona horaria). */
export function formatFechaGuia(fecha: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha);
  return m ? `${Number(m[3])} ${MESES[Number(m[2]) - 1] ?? m[2]} ${m[1]}` : '—';
}

export function mapGuiaLinea(raw: Row): GuiaLinea | null {
  const codigo = text(field(raw, 'codigo'));
  if (!codigo) return null;
  return { idmaeddo: num(field(raw, 'idmaeddo')), codigo, descripcion: text(field(raw, 'descripcion')), cantidad: num(field(raw, 'cantidad')), unidad: text(field(raw, 'unidad')) };
}

/** Orden del servidor por IDMAEDDO (orden de captura de la guía). */
export const mapGuiaLineas = (rows: Row[]): GuiaLinea[] =>
  rows.map(mapGuiaLinea).filter((l): l is GuiaLinea => l !== null).sort((a, b) => a.idmaeddo - b.idmaeddo);
