import { returnTotal, settleExchange, validateReturn, type ReturnRequest, type Settlement } from '../domain/returns';
import { enqueue } from './outbox';
import { atomic } from './tx';
import { repos } from './repositories';
import type { BranchKey, PayMethod, ReturnDoc } from './types';

export interface RegisterReturnInput {
  companyId: string;
  branch: BranchKey;
  saleId: string;
  requested: ReturnRequest[];
  reason: string;
  resolution: 'refund' | 'exchange';
  refundMethod: PayMethod;
  restock: boolean;
  exchange?: ReturnRequest[];
  authorizedBy: string;
}

export type RegisterReturnResult =
  | { ok: true; doc: ReturnDoc; settlement: Settlement }
  | { ok: false; reason: 'not_found' | 'authorization_required' | 'shift_closed' }
  | { ok: false; reason: 'invalid'; error: string }
  | { ok: false; reason: 'stock'; productId: string };

/** Registra una devolución (reembolso o cambio) con autorización; actualiza ticket, inventario y caja. */
export const registerReturn = (input: RegisterReturnInput) => atomic(() => registerReturnTx(input));

async function registerReturnTx(input: RegisterReturnInput): Promise<RegisterReturnResult> {
  const { companyId, branch } = input;
  const sale = await repos.sale.byId(companyId, input.saleId);
  if (!sale) return { ok: false, reason: 'not_found' };
  if (!input.authorizedBy.trim()) return { ok: false, reason: 'authorization_required' };
  const check = validateReturn(sale, input.requested);
  if (!check.ok) return { ok: false, reason: 'invalid', error: check.error ?? 'Devolución inválida.' };

  const asked = input.requested.filter((r) => r.qty > 0);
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
    : { kind: 'refund', amount: returned };

  // Venta a crédito: lo devuelto primero baja la deuda del cliente; solo el excedente (lo ya pagado) sale por la forma elegida.
  const creditApplied = sale.method === 'credit' && settlement.kind === 'refund' ? Math.min(settlement.amount, sale.creditBalance ?? 0) : 0;
  const payout = settlement.kind === 'refund' ? settlement.amount - creditApplied : 0;
  const cashRefund = payout > 0 && input.refundMethod === 'cash' ? payout : 0;
  const collected = settlement.kind === 'collect' ? settlement.amount : 0;
  const shift = await repos.shift.get(companyId, branch);
  if ((cashRefund > 0 || collected > 0) && !shift?.open) return { ok: false, reason: 'shift_closed' };

  sale.lines = sale.lines.map((l) => ({ ...l, returned: l.returned + (asked.find((a) => a.productId === l.productId)?.qty ?? 0) }));
  if (creditApplied > 0) {
    sale.creditBalance = (sale.creditBalance ?? 0) - creditApplied;
    const customer = await repos.customer.byId(companyId, sale.customerId);
    if (customer) await repos.customer.save({ ...customer, balance: Math.max(0, customer.balance - creditApplied) });
  }
  await repos.sale.save(sale);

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

  if (shift && (cashRefund > 0 || collected > 0)) {
    const m = input.refundMethod;
    await repos.shift.save({
      ...shift,
      cashRefunds: shift.cashRefunds + cashRefund,
      cashSales: shift.cashSales + (collected > 0 && m !== 'card' && m !== 'transfer' ? collected : 0),
      cardSales: shift.cardSales + (collected > 0 && m === 'card' ? collected : 0),
      transferSales: shift.transferSales + (collected > 0 && m === 'transfer' ? collected : 0)
    });
  }

  const doc: ReturnDoc = {
    id: await repos.folio.next(companyId, branch, 'return'), companyId, branch, saleId: sale.id,
    createdAt: new Date().toISOString(), lines: asked, reason: input.reason, resolution: input.resolution,
    refundMethod: input.refundMethod, total: returned, creditNoteRequired: sale.status === 'Facturado',
    authorizedBy: input.authorizedBy, exchange, settlement, restock: input.restock, creditApplied: creditApplied || undefined
  };
  await repos.return.save(doc);
  await enqueue({ type: 'return', companyId, idempotencyKey: `return:${companyId}:${doc.id}`, payload: { returnId: doc.id, saleId: sale.id } });
  return { ok: true, doc, settlement };
}
