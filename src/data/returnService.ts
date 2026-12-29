import { lineRefund, returnTotal, settleExchange, validateReturn, type ReturnRequest, type Settlement } from '../domain/returns';
import { creditExpiry } from './credits';
import { enqueue } from './outbox';
import { atomic } from './tx';
import { repos } from './repositories';
import type { Tender } from '../domain/payment';
import type { BranchKey, PayMethod, ReturnDoc, Sale, SaleLine } from './types';

export const UNPAID_RETURN = 'Venta pendiente de pago en caja: no hay importe que reembolsar.';

export interface RegisterReturnInput {
  companyId: string;
  branch: BranchKey;
  saleId: string;
  /**
   * Venta de la lista del servidor (`/recientes/`) que no está grabada en este equipo. Se usa en lugar de buscar `saleId` y no se guarda
   * en Dexie (no debe sumar a reportes ni al turno de esta caja); el servidor lleva el control de lo ya devuelto.
   */
  sale?: Sale;
  requested: ReturnRequest[];
  reason: string;
  /** `credit` = saldo a favor del cliente (sin mover caja) para pagar una nueva venta; solo clientes identificados. */
  resolution: 'refund' | 'exchange' | 'credit';
  refundMethod: PayMethod;
  restock: boolean;
  exchange?: ReturnRequest[];
  authorizedBy: string;
  /** Cajero que registra (nombre y KOFU): viajan en la outbox para grabar la devolución en el servidor. */
  cashier?: string;
  cashierCode?: string;
}

export type RegisterReturnResult =
  | { ok: true; doc: ReturnDoc; settlement: Settlement; /** Cambio de mercancía: la venta (2.º documento) por el artículo nuevo. */ exchangeSale?: Sale }
  | { ok: false; reason: 'not_found' | 'authorization_required' | 'shift_closed' }
  | { ok: false; reason: 'invalid'; error: string }
  | { ok: false; reason: 'stock'; productId: string };

/** Registra una devolución (reembolso o cambio) con autorización; actualiza ticket, inventario y caja. */
export const registerReturn = (input: RegisterReturnInput) => atomic(() => registerReturnTx(input));

async function registerReturnTx(input: RegisterReturnInput): Promise<RegisterReturnResult> {
  const { companyId, branch } = input;
  const external = input.sale && input.sale.id === input.saleId ? input.sale : undefined;
  const sale = external ? { ...external, lines: external.lines.map((l) => ({ ...l })) } : await repos.sale.byId(companyId, input.saleId);
  if (!sale) return { ok: false, reason: 'not_found' };
  if (!input.authorizedBy.trim()) return { ok: false, reason: 'authorization_required' };
  // Enviada a caja sin pago: no hubo dinero cobrado que reembolsar ni que aplicar a un cambio.
  if (sale.method === 'caja') return { ok: false, reason: 'invalid', error: UNPAID_RETURN };
  const check = validateReturn(sale, input.requested);
  if (!check.ok) return { ok: false, reason: 'invalid', error: check.error ?? 'Devolución inválida.' };

  const asked = input.requested.filter((r) => r.qty > 0);
  if (input.resolution === 'credit' && sale.customerId === 'public') return { ok: false, reason: 'invalid', error: 'El saldo a favor solo aplica a clientes identificados.' };
  const returned = returnTotal(sale, asked);
  const exchange = input.resolution === 'exchange' ? (input.exchange ?? []).filter((e) => e.qty > 0) : [];
  let exchangeValue = 0;
  for (const e of exchange) {
    const p = await repos.product.byId(companyId, e.productId);
    if (!p || (!p.service && e.qty > p.stock[branch])) return { ok: false, reason: 'stock', productId: e.productId };
    exchangeValue += p.price * e.qty;
  }
  const settlement: Settlement = input.resolution === 'exchange'
    ? settleExchange(returned, exchangeValue)
    : input.resolution === 'credit' ? { kind: 'even', amount: 0 }
    : { kind: 'refund', amount: returned };

  // Venta a crédito: lo devuelto primero baja la deuda del cliente; solo el excedente (lo ya pagado) sale por la forma elegida.
  const creditApplied = sale.method === 'credit' && (settlement.kind === 'refund' || input.resolution === 'credit') ? Math.min(input.resolution === 'credit' ? returned : settlement.amount, sale.creditBalance ?? 0) : 0;
  const payout = settlement.kind === 'refund' ? settlement.amount - creditApplied : 0;
  const cashRefund = payout > 0 && input.refundMethod === 'cash' ? payout : 0;
  const collected = settlement.kind === 'collect' ? settlement.amount : 0;
  const shift = await repos.shift.get(companyId, branch);
  if ((cashRefund > 0 || collected > 0 || exchange.length > 0) && !shift?.open) return { ok: false, reason: 'shift_closed' }; // el cambio genera una venta: requiere turno abierto

  // Foto de lo devuelto para el servidor: precio original y descuento prorrateado (importe = lo reembolsado); se toma antes de sumar a `returned`.
  const items: SaleLine[] = asked.map((a) => {
    const l = sale.lines.find((x) => x.productId === a.productId)!;
    return { ...l, qty: a.qty, returned: 0, discount: l.price * a.qty - lineRefund(l, a.qty) || undefined };
  });
  const exchangeItems: SaleLine[] = [];
  for (const e of exchange) {
    const p = (await repos.product.byId(companyId, e.productId))!;
    exchangeItems.push({ productId: p.id, name: p.name, sku: p.sku, qty: e.qty, price: p.price, returned: 0, unit1: p.unit1, unit2: p.unit2, rludpr: p.rludpr, tipr: p.tipr });
  }
  const customer = sale.customerId === 'public' ? undefined : await repos.customer.byId(companyId, sale.customerId);

  sale.lines = sale.lines.map((l) => ({ ...l, returned: l.returned + (asked.find((a) => a.productId === l.productId)?.qty ?? 0) }));
  if (creditApplied > 0) {
    sale.creditBalance = (sale.creditBalance ?? 0) - creditApplied;
    const customer = await repos.customer.byId(companyId, sale.customerId);
    if (customer) await repos.customer.save({ ...customer, balance: Math.max(0, customer.balance - creditApplied) });
  }
  if (!external) await repos.sale.save(sale);

  if (input.restock) {
    for (const a of asked) {
      const p = await repos.product.byId(companyId, a.productId);
      if (p && !p.service) await repos.product.adjustStock(companyId, branch, a.productId, a.qty);
    }
  }
  for (const e of exchange) {
    const p = await repos.product.byId(companyId, e.productId);
    if (p && !p.service) await repos.product.adjustStock(companyId, branch, e.productId, -e.qty);
  }

  // Cambio de mercancía = 2 documentos: la devolución (nota de crédito) y una venta por el artículo nuevo, pagada con la nota (NCV) + la diferencia.
  const exchangeValueTotal = exchangeItems.reduce((s, l) => s + l.price * l.qty, 0);
  const ncv = Math.min(returned, exchangeValueTotal);
  const m: 'cash' | 'card' | 'transfer' = input.refundMethod === 'card' || input.refundMethod === 'transfer' ? input.refundMethod : 'cash';
  if (shift && (cashRefund > 0 || collected > 0 || exchange.length > 0)) {
    await repos.shift.save({
      ...shift,
      cashRefunds: shift.cashRefunds + cashRefund,
      cashSales: shift.cashSales + (collected > 0 && m === 'cash' ? collected : 0),
      cardSales: shift.cardSales + (collected > 0 && m === 'card' ? collected : 0),
      transferSales: shift.transferSales + (collected > 0 && m === 'transfer' ? collected : 0),
      ...(exchange.length ? { tickets: shift.tickets + 1, salesTotal: shift.salesTotal + exchangeValueTotal, voucherSales: (shift.voucherSales ?? 0) + ncv } : {})
    });
  }

  const doc: ReturnDoc = {
    id: await repos.folio.next(companyId, branch, 'return'), companyId, branch, saleId: sale.id,
    createdAt: new Date().toISOString(), lines: asked, reason: input.reason, resolution: input.resolution,
    refundMethod: input.refundMethod, total: returned, creditNoteRequired: sale.status === 'Facturado',
    authorizedBy: input.authorizedBy, exchange, settlement, restock: input.restock, creditApplied: creditApplied || undefined,
    ...(input.resolution === 'credit' && returned - creditApplied > 0 ? { credit: { customerId: sale.customerId, amount: returned - creditApplied, remaining: returned - creditApplied, expiresAt: creditExpiry() } } : {}),
    items, exchangeItems, shiftNumber: shift?.number ?? sale.shiftNumber,
    customer: { id: sale.customerId, name: sale.customerName, rfc: sale.rfc, priceList: sale.priceList ?? customer?.priceList, creditDays: sale.creditDays }
  };
  let exchangeSale: Sale | undefined;
  if (exchange.length) {
    const payments: Tender[] = [{ method: 'voucher', amount: ncv, voucherId: doc.id }, ...(collected > 0 ? [{ method: m, amount: collected }] : [])];
    exchangeSale = {
      id: await repos.folio.next(companyId, branch, 'sale'), companyId, branch, createdAt: new Date().toISOString(), customerId: sale.customerId,
      customerName: sale.customerName, rfc: sale.rfc, total: exchangeValueTotal, method: collected > 0 ? 'mixed' : 'voucher',
      methodLabel: collected > 0 ? 'Pago mixto' : 'Saldo a favor', status: 'Pendiente', shiftNumber: shift!.number,
      lines: exchangeItems, payments, change: 0, creditDays: sale.creditDays, priceList: sale.priceList ?? customer?.priceList
    };
    doc.exchangeSaleId = exchangeSale.id;
    await repos.sale.save(exchangeSale);
  }
  await repos.return.save(doc);
  const who = { cashier: input.cashier, cashierCode: input.cashierCode };
  await enqueue({ type: 'return', companyId, idempotencyKey: `return:${companyId}:${doc.id}`, payload: { returnId: doc.id, saleId: sale.id, ...who } });
  // La venta del cambio se encola DESPUÉS de la devolución: su pago NCV referencia ese documento.
  if (exchangeSale) {
    await enqueue({
      type: 'sale', companyId, idempotencyKey: `sale:${companyId}:${exchangeSale.id}`, createdAt: new Date(Date.now() + 2).toISOString(),
      payload: { saleId: exchangeSale.id, branch, ...who, payments: exchangeSale.payments, lines: exchange.map((e) => ({ productId: e.productId, qty: e.qty })) }
    });
  }
  return { ok: true, doc, settlement, ...(exchangeSale ? { exchangeSale } : {}) };
}
