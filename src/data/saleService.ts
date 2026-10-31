import { allocateDiscount } from '../domain/promotions';
import { validatePayment, type Tender } from '../domain/payment';
import type { CartLine } from '../domain/types';
import { enqueue } from './outbox';
import { priceCart } from './pricing';
import { repos } from './repositories';
import type { BranchKey, PayMethod, Sale } from './types';

export interface CompleteSaleInput {
  companyId: string;
  branch: BranchKey;
  cashier: string;
  customerId: string;
  lines: CartLine[];
  payments: Tender[];
  allowNoStock?: boolean;
}

export type CompleteSaleResult =
  | { ok: true; sale: Sale; change: number }
  | { ok: false; reason: 'shift_closed' | 'empty' }
  | { ok: false; reason: 'stock'; productId: string; available: number }
  | { ok: false; reason: 'payment'; error: string };

const LABELS: Record<PayMethod, string> = {
  cash: 'Efectivo', card: 'Tarjeta', transfer: 'Transferencia', mixed: 'Pago mixto', credit: 'Crédito'
};

/** Registra una venta de contado: valida, asigna folio, descuenta stock, actualiza turno y encola en la outbox. */
export async function completeSale(input: CompleteSaleInput): Promise<CompleteSaleResult> {
  const { companyId, branch, lines } = input;
  if (!lines.length) return { ok: false, reason: 'empty' };
  const shift = await repos.shift.get(companyId, branch);
  if (!shift?.open) return { ok: false, reason: 'shift_closed' };

  const products = await Promise.all(lines.map((l) => repos.product.byId(companyId, l.productId)));
  const stockBefore = new Map<string, number>();
  for (let i = 0; i < lines.length; i++) {
    const p = products[i];
    if (!p || p.service) continue;
    const available = p.stock[branch];
    stockBefore.set(p.id, available);
    if (!input.allowNoStock && lines[i].qty > available) {
      return { ok: false, reason: 'stock', productId: p.id, available };
    }
  }

  const priced = await priceCart(companyId, lines);
  const total = priced.total;
  const check = validatePayment(total, input.payments);
  if (!check.ok) return { ok: false, reason: 'payment', error: check.error ?? 'Pago inválido.' };

  const shares = allocateDiscount(lines, priced.discount);
  const folio = await repos.folio.next(companyId, branch, 'sale');
  const customer = await repos.customer.byId(companyId, input.customerId);
  const used = input.payments.filter((p) => p.amount > 0);
  const method: PayMethod = used.length > 1 ? 'mixed' : used[0].method;

  const sale: Sale = {
    id: folio, companyId, branch, createdAt: new Date().toISOString(), customerId: input.customerId,
    customerName: customer?.name ?? 'Público en general', rfc: customer?.rfc ?? '', total, method,
    methodLabel: LABELS[method], status: 'Pendiente', shiftNumber: shift.number,
    lines: lines.map((l, i) => ({
      productId: l.productId, name: products[i]?.name ?? l.productId, sku: products[i]?.sku ?? '',
      qty: l.qty, price: Math.round((l.qty * l.unitPrice - shares[i]) / l.qty), returned: 0
    })),
    payments: used, change: check.change, discount: priced.discount || undefined, promotions: priced.applied.length ? priced.applied : undefined
  };
  await repos.sale.save(sale);

  for (const l of lines) {
    const p = products.find((x) => x?.id === l.productId);
    if (p && !p.service) await repos.product.adjustStock(companyId, branch, p.id, -l.qty);
  }

  const cash = used.filter((p) => p.method === 'cash').reduce((s, p) => s + p.amount, 0) - check.change;
  const card = used.filter((p) => p.method === 'card').reduce((s, p) => s + p.amount, 0);
  const transfer = used.filter((p) => p.method === 'transfer').reduce((s, p) => s + p.amount, 0);
  await repos.shift.save({
    ...shift, tickets: shift.tickets + 1, salesTotal: shift.salesTotal + total,
    cashSales: shift.cashSales + cash, cardSales: shift.cardSales + card, transferSales: shift.transferSales + transfer
  });

  await enqueue({
    type: 'sale', companyId, idempotencyKey: `sale:${companyId}:${folio}`,
    payload: {
      saleId: folio, branch, payments: used,
      lines: lines.map((l, i) => ({
        productId: l.productId, qty: l.qty, stockBefore: stockBefore.get(l.productId), service: products[i]?.service
      }))
    }
  });

  return { ok: true, sale, change: check.change };
}
