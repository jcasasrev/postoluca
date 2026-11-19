import { splitIva } from '../domain/money';
import type { Sale, SaleLine } from '../data/types';

/** Contexto del equipo/usuario que graba la venta. */
export interface VentaContext { kosu: string; kobo: string; caja: string; modalidad: string; cajero: string; /** KOFU: código de funcionario del cajero. */ kofu: string }

/** Cuerpo de `POST /ventas/`. Importes en pesos (la BD del sistema actual); el POS envía el folio y la clave de idempotencia. */
export interface VentaBody {
  folio: string; fecha: string; sucursal: string; bodega: string; caja: string; modalidad: string; cajero: string; kofu: string; turno: number;
  tipo: 'CONTADO' | 'CREDITO' | 'APARTADO';
  /** Tipo de documento (igual que `tipo`): la `forma` de cada pago es solo cómo se pagó, nunca el tipo de documento. */
  tipodoc: 'CONTADO' | 'CREDITO' | 'APARTADO';
  /** `lven`: lista de precios del cliente (público en general: TABPPZ1P). */
  cliente: { codigo: string; rfc: string; nombre: string; lven: string };
  subtotal: number; descuento: number; iva: number; total: number; cambio: number; vencimiento?: string;
  /** Días al vencimiento del cliente: público 0, mayoreo sus días de crédito, apartado su plazo. */
  diasvencimiento: number;
  partidas: Array<{
    /** Consecutivo de captura de 5 dígitos (`NULIDO`): '00001' el primer artículo capturado, '00002' el segundo… */
    nulido: string;
    /** Tipo de producto (TIPR); 'FPN' si el catálogo local aún no lo trae. */
    tipr: string;
    codigo: string; descripcion: string; cantidad: number; precio: number; descuento: number; precioLista?: number; importe: number;
    iva: number; subtotal: number; preciosiniva: number; unidad1: string; unidad2: string; udtrpr: number; rludpr: number;
  }>;
  /** `monto` = lo recibido; `cambio` = lo devuelto de ese pago (solo efectivo); `importe` = lo que abona al documento (monto − cambio). */
  pagos: Array<{ /** `tidp`: tipo de pago (EFE, TAR, TRA, NCV = nota de crédito de venta/devolución). */ tidp: 'EFE' | 'TAR' | 'TRA' | 'NCV'; forma: 'EFECTIVO' | 'TARJETA' | 'TRANSFERENCIA' | 'NCV'; monto: number; importe: number; cambio: number; banco?: string; referencia?: string; /** Con `NCV`: folio de la devolución cuyo saldo a favor se aplica. */ documento?: string }>;
}

/** `NULIDO` de la partida en la posición `i` (base 0): consecutivo de captura de 5 dígitos. Reutilizable por devoluciones. */
export const nulido = (i: number): string => String(i + 1).padStart(5, '0');
export const DEFAULT_TIPR = 'FPN';
/** Lista de precios (LVEN) por defecto de público en general. */
export const PUBLIC_LVEN = 'TABPPZ1P';
export const pesos = (cents: number) => Math.round(cents) / 100;
/** Precio unitario sin IVA (16 % incluido en el precio), en pesos con 4 decimales: no es exacto a centavos. */
const sinIva = (cents: number) => Math.round((cents / 1.16) * 100) / 10000;
const FORMA = { cash: 'EFECTIVO', card: 'TARJETA', transfer: 'TRANSFERENCIA', voucher: 'NCV' } as const;
const TIDP = { cash: 'EFE', card: 'TAR', transfer: 'TRA', voucher: 'NCV' } as const;

/** Partidas del contrato (compartidas por ventas, pendientes y devoluciones) y sus totales en centavos. El IVA se desglosa por partida (redondeo por línea) y el encabezado es la suma: partidas y total cuadran al centavo. */
export function buildPartidas(saleLines: SaleLine[]): { partidas: VentaBody['partidas']; subtotal: number; iva: number } {
  const lines = saleLines.map((l) => ({ l, importe: l.price * l.qty - (l.discount ?? 0) })).map((x) => ({ ...x, ...splitIva(x.importe) }));
  return {
    subtotal: lines.reduce((t, x) => t + x.subtotal, 0), iva: lines.reduce((t, x) => t + x.iva, 0),
    partidas: lines.map(({ l, importe, subtotal: sub, iva: tax }, i) => ({
      nulido: nulido(i), tipr: l.tipr || DEFAULT_TIPR, codigo: l.productId, descripcion: l.name, cantidad: l.qty, precio: pesos(l.price), descuento: pesos(l.discount ?? 0),
      ...(l.listPrice ? { precioLista: pesos(l.listPrice) } : {}), importe: pesos(importe),
      iva: pesos(tax), subtotal: pesos(sub), preciosiniva: sinIva(l.price),
      unidad1: l.unit1 || 'PZ', unidad2: l.unit2 || 'PZ', udtrpr: 1, rludpr: l.rludpr && l.rludpr > 0 ? l.rludpr : 1
    }))
  };
}

/** Traduce la venta local (centavos) al contrato del backend. Único punto a ajustar si cambian los nombres de campo. */
export function ventaBody(sale: Sale, ctx: VentaContext): VentaBody {
  const credit = sale.method === 'credit';
  const kind = sale.origin === 'layaway' ? 'APARTADO' : credit ? 'CREDITO' : 'CONTADO';
  const { partidas, subtotal, iva } = buildPartidas(sale.lines);
  return {
    folio: sale.id, fecha: sale.createdAt, sucursal: ctx.kosu, bodega: ctx.kobo, caja: ctx.caja, modalidad: ctx.modalidad, cajero: ctx.cajero, kofu: ctx.kofu,
    turno: sale.shiftNumber, tipo: kind, tipodoc: kind,
    // Público en general: código interno C + sucursal + 0000 (solo para el servidor; localmente sigue siendo 'public').
    cliente: { codigo: sale.customerId === 'public' ? `C${ctx.kosu}0000` : sale.customerId, rfc: sale.rfc, nombre: sale.customerName, lven: sale.priceList || (sale.customerId === 'public' ? PUBLIC_LVEN : '') },
    subtotal: pesos(subtotal), descuento: pesos(sale.discount ?? 0), iva: pesos(iva), total: pesos(sale.total), cambio: pesos(sale.change ?? 0),
    ...(credit && sale.creditDue ? { vencimiento: sale.creditDue } : {}),
    diasvencimiento: sale.creditDays ?? 0,
    partidas,
    // Crédito: sin pagos (no se recibió dinero). Apartado: el anticipo es un pago más (viaja en `sale.payments`).
    pagos: pagos(sale)
  };
}

/** El cambio sale del efectivo: se reparte entre los pagos en efectivo en orden, sin pasar de lo recibido en cada uno. */
function pagos(sale: Sale): VentaBody['pagos'] {
  let change = sale.change ?? 0;
  return (sale.payments ?? []).filter((p) => p.amount > 0).map((p) => {
    const cambio = p.method === 'cash' ? Math.min(change, p.amount) : 0;
    change -= cambio;
    return { tidp: TIDP[p.method], forma: FORMA[p.method], monto: pesos(p.amount), importe: pesos(p.amount - cambio), cambio: pesos(cambio),
      ...(p.method === 'card' && p.bank ? { banco: p.bank } : {}), ...(p.method !== 'cash' && p.method !== 'voucher' && p.reference?.trim() ? { referencia: p.reference.trim() } : {}),
      ...(p.method === 'voucher' && p.voucherId ? { documento: p.voucherId } : {}) };
  });
}
