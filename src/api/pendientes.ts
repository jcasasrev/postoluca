import type { BranchKey, Sale } from '../data/types';
import { toCents } from '../domain/money';
import { ApiError } from './errors';
import { ventaBody, type VentaBody, type VentaContext } from './ventaBody';

/**
 * Ventas pendientes guardadas en la base de datos (recuperables desde cualquier sesión o terminal).
 * Los nombres de campo de ambos GET son SUPUESTOS (estilo Random/ERP: IDMAEEDO, NUDO, ENDO, FEEMDO, VABRDO, KOPRCT…):
 * todo el mapeo vive aquí, con alias, para ajustarlo cuando se conozca la respuesta real.
 */

/** Respuesta real: `{ kasiedo: [{ IDMAEEDO, NumDocumento, Entidad, Importe, FechaEmsion }] }` (sin nombre de cliente, cajero ni número de artículos; `Entidad` vacía = público). */
/** Fila del listado `GET /ventas-pendientes/:sucursal`. */
export interface PendienteResumen {
  /** `itemCount` 0 = el listado no lo trae. */
  idmaeedo: number | string; folio: string; customerId: string; customerName: string;
  /** Fecha tal como la manda el servidor. */
  createdAt: string; total: number; itemCount: number; cashier?: string;
}
/** Respuesta real: `{ detalleKasiedo: [{ IDMAEEDO, NumeroPartida, CodigoProducto, NombreProducto, Cantidad, PrecioSinIVA, Importe, IVA, Total, Unidad }] }`. */
/** Partida de `GET /detalle-kasiedo/:idmaeedo`. */
export interface PendienteLinea { code: string; name: string; qty: number; price: number; /** `NULIDO`: consecutivo de captura ('00001'); vacío si el servidor no lo manda. */ nulido: string }

type Row = Record<string, unknown>;
const text = (v: unknown) => (v == null ? '' : String(v).trim());

/** Primer valor no vacío entre varios nombres de campo, sin distinguir mayúsculas. */
function pick(raw: Row, ...keys: string[]): unknown {
  const lower = new Map(Object.entries(raw).map(([k, v]) => [k.toLowerCase(), v]));
  for (const k of keys) {
    const v = lower.get(k.toLowerCase());
    if (v !== undefined && v !== null && text(v) !== '') return v;
  }
  return undefined;
}
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const cents = (v: unknown) => toCents(String(num(v)));

/** Arreglo de filas: la respuesta misma, la primera de las claves conocidas o, si no, la primera propiedad que sea arreglo. */
export function pendienteRows(data: unknown, ...keys: string[]): Row[] {
  if (Array.isArray(data)) return data as Row[];
  const d = data as Row | null;
  if (d && typeof d === 'object') {
    for (const k of keys) if (Array.isArray(d[k])) return d[k] as Row[];
    const any = Object.values(d).find(Array.isArray);
    if (any) return any as Row[];
  }
  throw new ApiError('client', 'Respuesta inesperada del servidor.');
}

function toId(v: unknown): number | string | undefined {
  const t = text(v);
  if (!t) return undefined;
  return /^\d+$/.test(t) ? Number(t) : t;
}

/** null si la fila no trae `IDMAEEDO` (sin él no se puede pedir el detalle). */
export function mapPendiente(raw: Row): PendienteResumen | null {
  const idmaeedo = toId(pick(raw, 'IDMAEEDO'));
  if (idmaeedo === undefined) return null;
  const cashier = text(pick(raw, 'FUNCIONARIO', 'cajero', 'KOFU'));
  return {
    idmaeedo,
    folio: text(pick(raw, 'NumDocumento', 'NUDO', 'folio', 'NumeroDocumento', 'numero')) || String(idmaeedo),
    customerId: text(pick(raw, 'Entidad', 'ENDO', 'CodigoCliente', 'cliente', 'codigo')),
    customerName: text(pick(raw, 'RazonSocial', 'NOKOEN', 'nombre')),
    createdAt: text(pick(raw, 'FechaEmsion', 'FechaEmision', 'FEEMDO', 'fecha', 'Femision', 'createdAt')),
    total: cents(pick(raw, 'Importe', 'VABRDO', 'total')),
    itemCount: Math.max(0, Math.round(num(pick(raw, 'articulos', 'partidas', 'CantidadArticulos', 'items')))),
    ...(cashier ? { cashier } : {})
  };
}

/** Descarta partidas sin código o sin cantidad positiva. */
export function mapPendienteLinea(raw: Row): PendienteLinea | null {
  const code = text(pick(raw, 'CodigoProducto', 'KOPRCT', 'codigo', 'KOPR'));
  const qty = num(pick(raw, 'Cantidad', 'CAPRCO1', 'CANTIDAD'));
  if (!code || qty <= 0) return null;
  return { code, name: text(pick(raw, 'NombreProducto', 'NOKOPRCT', 'descripcion', 'NOKOPR')), qty, price: cents(pick(raw, 'PrecioSinIVA', 'PPPRNE', 'PRECIO', 'precio')),
    nulido: text(pick(raw, 'NULIDO', 'NumeroPartida')) };
}

/**
 * Cuerpo de `POST /kassido/` (en desarrollo): igual que la venta (con `folio`: consecutivo numérico de 10 dígitos que genera el POS),
 * tipo `PENDIENTE`, sin pagos ni cambio.
 */
export type PendienteBody = Omit<VentaBody, 'tipo' | 'tipodoc' | 'pagos' | 'cambio'> & { tipo: 'PENDIENTE'; tipodoc: 'PENDIENTE' };

/** Folio de 10 dígitos del servidor: numérico con ceros a la izquierda (`316173` → `0000316173`); lo no numérico se deja igual. */
export const folio10 = (f: string): string => (/^\d{1,10}$/.test(f.trim()) ? f.trim().padStart(10, '0') : f.trim());

export interface PendienteInput {
  folio: string; companyId: string; branch: BranchKey; createdAt: string; shiftNumber: number;
  customerId: string; customerName: string; rfc: string; /** Días de crédito del cliente (público 0). */ creditDays?: number; /** LVEN del cliente. */ priceList?: string;
  lines: Array<{ productId: string; name: string; sku: string; qty: number; unitPrice: number; listPrice?: number; unit1?: string; unit2?: string; rludpr?: number; tipr?: string }>;
}

/** Traduce el ticket en curso al contrato del backend reutilizando `ventaBody` (un solo lugar para partidas, IVA y cliente público). */
export function pendienteBody(p: PendienteInput, ctx: VentaContext): PendienteBody {
  const total = p.lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
  const sale: Sale = {
    id: p.folio, companyId: p.companyId, branch: p.branch, createdAt: p.createdAt, customerId: p.customerId, customerName: p.customerName, rfc: p.rfc,
    total, method: 'cash', methodLabel: '', status: 'Pendiente', shiftNumber: p.shiftNumber, creditDays: p.creditDays, priceList: p.priceList,
    lines: p.lines.map((l) => ({
      productId: l.productId, name: l.name, sku: l.sku, qty: l.qty, price: l.unitPrice, returned: 0,
      listPrice: l.listPrice, unit1: l.unit1, unit2: l.unit2, rludpr: l.rludpr, tipr: l.tipr
    }))
  };
  const { pagos: _pagos, cambio: _cambio, ...rest } = ventaBody(sale, ctx);
  return { ...rest, tipo: 'PENDIENTE', tipodoc: 'PENDIENTE' };
}
