/**
 * Ventas recientes de la sucursal (`GET /recientes/:sucursal`). El servidor manda una fila por artículo, a propósito sin precios ni totales:
 * `{ success, recientes: [{ Id, Fecha, NumDocumento, Cliente, Codigo, Descripcion, Cantidad, Vendedor, Hora }] }`.
 * Aquí se agrupan por documento (`Id`) conservando el orden del servidor (más recientes primero).
 */
import { ApiError } from './errors';

export interface RecienteLinea { code: string; name: string; qty: number }
export interface RecienteVenta {
  /** `Id` del documento en el servidor (IDMAEEDO). */
  idmaeedo: string;
  /** `NumDocumento`: folio impreso del ticket. */
  folio: string;
  /** Fecha y hora locales (`AAAA-MM-DDTHH:MM:SS`, sin zona: hora de la sucursal). */
  createdAt: string;
  customerCode: string;
  seller: string;
  lines: RecienteLinea[];
  pieces: number;
}

type Row = Record<string, unknown>;
const text = (v: unknown) => (v == null ? '' : String(v).trim());

export function mapRecientes(data: unknown): RecienteVenta[] {
  const d = data as Row | null;
  if (d && !Array.isArray(d) && d.success === false) throw new ApiError('client', 'No se pudieron obtener las ventas recientes.');
  const rows = Array.isArray(d) ? d : [d?.recientes, d?.ventasRecientes, d?.data].find(Array.isArray) ?? Object.values(d ?? {}).find(Array.isArray);
  if (!Array.isArray(rows)) throw new ApiError('client', 'Respuesta inesperada del servidor.');
  const out = new Map<string, RecienteVenta>();
  for (const raw of rows as Row[]) {
    if (!raw || typeof raw !== 'object') continue;
    const folio = text(raw.NumDocumento);
    const id = text(raw.Id) || folio;
    if (!id || !folio) continue;
    let doc = out.get(id);
    if (!doc) {
      const day = text(raw.Fecha).slice(0, 10);
      const hm = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(text(raw.Hora));
      const hour = hm ? `${hm[1]!.padStart(2, '0')}:${hm[2]}:${hm[3] ?? '00'}` : '00:00:00';
      doc = { idmaeedo: id, folio, createdAt: day ? `${day}T${hour}` : '', customerCode: text(raw.Cliente), seller: text(raw.Vendedor), lines: [], pieces: 0 };
      out.set(id, doc);
    }
    const code = text(raw.Codigo);
    const qty = Number(raw.Cantidad) || 0;
    if (!code || qty <= 0) continue;
    const same = doc.lines.find((l) => l.code === code);
    if (same) same.qty += qty;
    else doc.lines.push({ code, name: text(raw.Descripcion) || code, qty });
    doc.pieces += qty;
  }
  return [...out.values()];
}
