import type { ReturnDoc } from '../data/types';
import { buildPartidas, pesos, PUBLIC_LVEN, type VentaBody, type VentaContext } from './ventaBody';

/**
 * Cuerpo de `POST /devoluciones/` (contrato SUPUESTO: se ajusta cuando se conozca el del backend; todo el mapeo vive aquí).
 * Importes en pesos. `partidas` = lo devuelto (importe = lo reembolsado, con el descuento ya prorrateado); `cambio` = artículos nuevos
 * que se entregan a cambio (solo con `resolucion: 'CAMBIO'`); `liquidacion` = la diferencia que se paga o se cobra.
 */
export interface DevolucionBody {
  folio: string; fecha: string; sucursal: string; bodega: string; caja: string; modalidad: string; cajero: string; kofu: string; turno: number;
  tipo: 'DEVOLUCION'; tipodoc: 'DEVOLUCION';
  /** Folio de la venta de origen. */
  documentoorigen: string;
  motivo: string; autorizo: string; resolucion: 'REEMBOLSO' | 'CAMBIO' | 'SALDO_A_FAVOR';
  /** ¿La mercancía regresa al inventario? */
  reingreso: boolean;
  /** ¿La venta origen ya estaba facturada (requiere nota de crédito)? */
  notacredito: boolean;
  cliente: VentaBody['cliente'];
  diasvencimiento: number;
  subtotal: number; iva: number; total: number;
  partidas: VentaBody['partidas'];
  /** Folio de la venta (2.º documento) del cambio de mercancía; los artículos nuevos van en esa venta, no aquí. */
  ventacambio?: string;
  cambio: VentaBody['partidas'];
  /** Reembolso (se paga al cliente), cobro (el cambio vale más) o sin diferencia; `aplicadocredito` = lo que bajó la deuda del cliente. */
  /** `saldoafavor`: monto que queda a favor del cliente para pagar otra venta y su vigencia (AAAA-MM-DD). */
  saldoafavor?: { monto: number; vigencia: string };
  liquidacion: { tipo: 'REEMBOLSO' | 'COBRO' | 'SIN_DIFERENCIA' | 'SALDO_A_FAVOR'; monto: number; forma: 'EFECTIVO' | 'TARJETA' | 'TRANSFERENCIA'; aplicadocredito: number };
}

const FORMA = { cash: 'EFECTIVO', card: 'TARJETA', transfer: 'TRANSFERENCIA' } as const;
const TIPO = { refund: 'REEMBOLSO', collect: 'COBRO', even: 'SIN_DIFERENCIA' } as const;

/** Traduce la devolución local (centavos) al contrato del backend. */
export function devolucionBody(doc: ReturnDoc, ctx: VentaContext): DevolucionBody {
  const returned = buildPartidas(doc.items ?? []);
  const customer = doc.customer;
  const isPublic = !customer || customer.id === 'public';
  const method = doc.refundMethod === 'card' || doc.refundMethod === 'transfer' ? doc.refundMethod : 'cash';
  const settlement = doc.settlement ?? { kind: 'refund' as const, amount: doc.total };
  return {
    folio: doc.id, fecha: doc.createdAt, sucursal: ctx.kosu, bodega: ctx.kobo, caja: ctx.caja, modalidad: ctx.modalidad, cajero: ctx.cajero, kofu: ctx.kofu,
    turno: ctx.turno ?? doc.shiftNumber ?? 0, tipo: 'DEVOLUCION', tipodoc: 'DEVOLUCION',
    documentoorigen: doc.saleId, motivo: doc.reason, autorizo: doc.authorizedBy, resolucion: doc.resolution === 'exchange' ? 'CAMBIO' : doc.resolution === 'credit' ? 'SALDO_A_FAVOR' : 'REEMBOLSO',
    reingreso: !!doc.restock, notacredito: doc.creditNoteRequired,
    cliente: {
      codigo: isPublic ? `C${ctx.kosu}0000` : customer.id, rfc: customer?.rfc ?? '', nombre: customer?.name ?? 'Público en general',
      lven: customer?.priceList || (isPublic ? PUBLIC_LVEN : '')
    },
    diasvencimiento: customer?.creditDays ?? 0,
    subtotal: pesos(returned.subtotal), iva: pesos(returned.iva), total: pesos(doc.total),
    partidas: returned.partidas,
    ...(doc.exchangeSaleId ? { ventacambio: doc.exchangeSaleId } : {}),
    cambio: doc.exchangeSaleId ? [] : buildPartidas(doc.exchangeItems ?? []).partidas,
    ...(doc.credit ? { saldoafavor: { monto: pesos(doc.credit.amount), vigencia: doc.credit.expiresAt } } : {}),
    liquidacion: { tipo: doc.resolution === 'credit' ? 'SALDO_A_FAVOR' : TIPO[settlement.kind], monto: pesos(doc.resolution === 'credit' ? doc.credit?.amount ?? 0 : settlement.amount), forma: FORMA[method], aplicadocredito: pesos(doc.creditApplied ?? 0) }
  };
}
