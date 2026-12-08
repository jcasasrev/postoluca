import { validatePayment, type Tender } from '../domain/payment';
import { customerDays } from '../domain/creditTerms';
import type { CartLine } from '../domain/types';
import { db } from './db';
import { checkCredits, moveCredits } from './credits';
import { enqueue } from './outbox';
import { priceCart, type PricedCart } from './pricing';
import { repos } from './repositories';
import { atomic } from './tx';
import type { BranchKey, PayMethod, Sale } from './types';

export interface CompleteSaleInput {
  companyId: string;
  branch: BranchKey;
  cashier: string;
  /** KOFU (código de funcionario) del cajero; viaja a la outbox junto al nombre. */
  cashierCode?: string;
  customerId: string;
  lines: CartLine[];
  payments: Tender[];
  allowNoStock?: boolean;
}

export type CompleteSaleResult =
  | { ok: true; sale: Sale; change: number }
  | { ok: false; reason: 'shift_closed' | 'empty' }
  | { ok: false; reason: 'stock'; productId: string; available: number }
  | { ok: false; reason: 'unknown_product'; productId: string }
  | { ok: false; reason: 'payment'; error: string };

const LABELS: Record<PayMethod, string> = {
  cash: 'Efectivo', card: 'Tarjeta', transfer: 'Transferencia', mixed: 'Pago mixto', credit: 'Crédito', voucher: 'Saldo a favor', caja: 'Por cobrar en caja'
};

/** Registra una venta de contado: valida, asigna folio, descuenta stock, actualiza turno y encola en la outbox. */
export async function completeSale(input: CompleteSaleInput): Promise<CompleteSaleResult> {
  const priced = await priceCart(input.companyId, input.lines); // fuera de la transacción: no necesita aislamiento
  return atomic(() => completeSaleTx(input, priced));
}

export type SendToCajaInput = Omit<CompleteSaleInput, 'payments'> & { /** Nombre de quien compra (obligatorio). */ observation: string };

/**
 * «Enviar a caja»: registra la venta sin pagos (CONTADO, pago pendiente) para cobrarla después en caja.
 * Mismo núcleo que `completeSale` (turno, stock, folio, inventario, outbox) pero sin validar pagos ni mover efectivo.
 */
export async function sendSaleToCaja(input: SendToCajaInput): Promise<CompleteSaleResult> {
  const observation = input.observation.replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!observation) return { ok: false, reason: 'payment', error: 'Escribe el nombre del cliente.' };
  const priced = await priceCart(input.companyId, input.lines);
  return atomic(() => completeSaleTx({ ...input, payments: [] }, priced, { observation }));
}

async function completeSaleTx(input: CompleteSaleInput, priced: PricedCart, unpaid?: { observation: string }): Promise<CompleteSaleResult> {
  const { companyId, branch, lines } = input;
  if (!lines.length) return { ok: false, reason: 'empty' };
  const shift = await repos.shift.get(companyId, branch);
  if (!shift?.open) return { ok: false, reason: 'shift_closed' };

  const products = await Promise.all(lines.map((l) => repos.product.byId(companyId, l.productId)));
  const missing = lines.find((_, i) => !products[i]);
  if (missing) return { ok: false, reason: 'unknown_product', productId: missing.productId }; // nunca mezcla catálogos de otra empresa
  const stockBefore = new Map<string, number>();
  for (let i = 0; i < lines.length; i++) {
    const p = products[i]!;
    if (p.service) continue;
    const available = p.stock[branch];
    stockBefore.set(p.id, available);
    if (!input.allowNoStock && lines[i].qty > available) {
      return { ok: false, reason: 'stock', productId: p.id, available };
    }
  }

  const total = priced.total;
  if (!(total > 0)) return { ok: false, reason: 'payment', error: 'El total de la venta debe ser mayor a cero.' };
  // Enviar a caja: sin pagos que validar ni saldos a favor que aplicar.
  const check = unpaid ? { ok: true, change: 0 } : validatePayment(total, input.payments);
  if (!check.ok) return { ok: false, reason: 'payment', error: check.error ?? 'Pago inválido.' };

  const vouchers = unpaid ? { ok: true as const, used: [] } : await checkCredits(companyId, input.customerId, input.payments);
  if (!vouchers.ok) return { ok: false, reason: 'payment', error: vouchers.error };
  const folio = await repos.folio.next(companyId, branch, 'sale');
  const customer = await repos.customer.byId(companyId, input.customerId);
  const used = input.payments.filter((p) => p.amount > 0);
  const method: PayMethod = unpaid ? 'caja' : used.length > 1 ? 'mixed' : used[0].method;

  const sale: Sale = {
    id: folio, companyId, branch, createdAt: new Date().toISOString(), customerId: input.customerId,
    customerName: customer?.name ?? 'Público en general', rfc: customer?.rfc ?? '', total, method,
    methodLabel: LABELS[method], status: 'Pendiente', shiftNumber: shift.number,
    lines: lines.map((l, i) => ({
      productId: l.productId, name: products[i]!.name, sku: products[i]!.sku, qty: l.qty, price: l.unitPrice,
      returned: 0, discount: priced.shares[i] || undefined, listPrice: l.listPrice,
      unit1: products[i]!.unit1, unit2: products[i]!.unit2, rludpr: products[i]!.rludpr, tipr: products[i]!.tipr
    })),
    payments: used, change: check.change, discount: priced.discount || undefined, creditDays: customerDays(customer?.terms), priceList: customer?.priceList,
    promotions: priced.applied.length ? priced.applied : undefined,
    ...(unpaid ? { observation: unpaid.observation } : {})
  };
  await repos.sale.save(sale);

  for (const l of lines) {
    const p = products.find((x) => x?.id === l.productId)!;
    if (!p.service) await repos.product.adjustStock(companyId, branch, p.id, -l.qty);
  }

  const cash = used.filter((p) => p.method === 'cash').reduce((s, p) => s + p.amount, 0) - check.change;
  const card = used.filter((p) => p.method === 'card').reduce((s, p) => s + p.amount, 0);
  const transfer = used.filter((p) => p.method === 'transfer').reduce((s, p) => s + p.amount, 0);
  const voucher = used.filter((p) => p.method === 'voucher').reduce((s, p) => s + p.amount, 0);
  await moveCredits(vouchers.used); // el saldo a favor usado se descuenta en la misma transacción
  await repos.shift.save({
    ...shift, tickets: shift.tickets + 1, salesTotal: shift.salesTotal + total, voucherSales: (shift.voucherSales ?? 0) + voucher,
    cashSales: shift.cashSales + cash, cardSales: shift.cardSales + card, transferSales: shift.transferSales + transfer
  });

  await enqueue({
    type: 'sale', companyId, idempotencyKey: `sale:${companyId}:${folio}`,
    payload: {
      saleId: folio, branch, cashier: input.cashier, cashierCode: input.cashierCode, payments: used,
      lines: lines.map((l, i) => ({ productId: l.productId, qty: l.qty, stockBefore: stockBefore.get(l.productId), service: products[i]!.service }))
    }
  });

  return { ok: true, sale, change: check.change };
}

export type CancelRejectedResult = { ok: true } | { ok: false; reason: 'authorization_required' | 'not_found' | 'invalid_state' };

/** Resuelve un rechazo del sistema actual cancelando el ticket local: revierte inventario y turno y cierra la operación. */
export function cancelRejectedSale(outboxId: string, authorizedBy: string): Promise<CancelRejectedResult> {
  return atomic(async () => {
    if (!authorizedBy.trim()) return { ok: false, reason: 'authorization_required' } as const;
    const row = await db.outbox.get(outboxId);
    const payload = row?.payload as { saleId?: string; lines?: Array<{ productId: string; stockBefore?: number; qty: number; service?: boolean }> } | undefined;
    if (!row || row.type !== 'sale' || !payload?.saleId) return { ok: false, reason: 'not_found' } as const;
    if (row.status === 'done' || row.status === 'cancelled') return { ok: false, reason: 'invalid_state' } as const;
    const sale = await repos.sale.byId(row.companyId, payload.saleId);
    if (!sale || sale.status === 'Cancelado') return { ok: false, reason: 'invalid_state' } as const;

    for (const l of payload.lines ?? []) {
      if (l.service) continue;
      const restore = l.stockBefore === undefined ? l.qty : Math.min(l.qty, l.stockBefore);
      await repos.product.adjustStock(sale.companyId, sale.branch, l.productId, restore);
    }
    const shift = await repos.shift.get(sale.companyId, sale.branch);
    if (shift && shift.number === sale.shiftNumber) {
      const used = sale.payments ?? [];
      const sum = (m: Tender['method']) => used.filter((p) => p.method === m).reduce((s, p) => s + p.amount, 0);
      await repos.shift.save({
        ...shift, tickets: shift.tickets - 1, salesTotal: shift.salesTotal - sale.total,
        cashSales: shift.cashSales - (sum('cash') - (sale.change ?? 0)), cardSales: shift.cardSales - sum('card'),
        transferSales: shift.transferSales - sum('transfer'), voucherSales: (shift.voucherSales ?? 0) - sum('voucher')
      });
    }
    // El saldo a favor aplicado a la venta cancelada vuelve a la devolución.
    const back: Array<{ doc: NonNullable<Awaited<ReturnType<typeof repos.return.byId>>>; amount: number }> = [];
    for (const p of (sale.payments ?? []).filter((x) => x.method === 'voucher' && x.voucherId)) {
      const doc = await repos.return.byId(sale.companyId, p.voucherId!);
      if (doc?.credit) back.push({ doc, amount: p.amount });
    }
    await moveCredits(back, -1);
    await repos.sale.save({ ...sale, status: 'Cancelado' });
    await db.outbox.put({ ...row, status: 'cancelled', rejection: row.rejection });
    return { ok: true } as const;
  });
}
