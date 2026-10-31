import { allocatePayment } from '../domain/allocation';
import { canSellOnCredit } from '../domain/credit';
import { minLayawayDeposit } from '../domain/layaway';
import type { TenderMethod } from '../domain/payment';
import type { CartLine } from '../domain/types';
import { enqueue } from './outbox';
import { atomic } from './tx';
import { priceCart, type PricedCart } from './pricing';
import { repos } from './repositories';
import type { BranchKey, Customer, Layaway, PayMethod, Payment, Sale, Shift } from './types';

const METHOD_LABEL: Record<PayMethod, string> = {
  cash: 'Efectivo', card: 'Tarjeta', transfer: 'Transferencia', mixed: 'Pago mixto', credit: 'Crédito'
};

const addDays = (days: number) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
const today = () => new Date().toISOString().slice(0, 10);
export const termDays = (terms: string) => Number(terms.match(/\d+/)?.[0] ?? 30);

export interface Account {
  kind: 'layaway' | 'credit';
  id: string;
  branch: BranchKey;
  customerId: string;
  customerName: string;
  total: number;
  paid: number;
  balance: number;
  dueDate?: string;
  createdAt: string;
}

/** Cuentas por cobrar abiertas: apartados activos y ventas a crédito con saldo. */
export async function openAccounts(companyId: string, branch?: BranchKey): Promise<Account[]> {
  const [layaways, sales] = await Promise.all([repos.layaway.list(companyId), repos.sale.list(companyId)]);
  const out: Account[] = [];
  for (const l of layaways) {
    if (l.status === 'Activo' && l.balance > 0 && (!branch || l.branch === branch)) {
      out.push({ kind: 'layaway', id: l.id, branch: l.branch, customerId: l.customerId, customerName: l.customerName, total: l.total, paid: l.total - l.balance, balance: l.balance, dueDate: l.dueDate, createdAt: l.createdAt });
    }
  }
  for (const s of sales) {
    if (s.method === 'credit' && (s.creditBalance ?? 0) > 0 && s.status !== 'Cancelado' && (!branch || s.branch === branch)) {
      out.push({ kind: 'credit', id: s.id, branch: s.branch, customerId: s.customerId, customerName: s.customerName, total: s.total, paid: s.creditPaid ?? 0, balance: s.creditBalance ?? 0, dueDate: s.creditDue, createdAt: s.createdAt });
    }
  }
  return out;
}

async function isOverdue(companyId: string, customerId: string): Promise<boolean> {
  return (await openAccounts(companyId)).some((a) => a.kind === 'credit' && a.customerId === customerId && !!a.dueDate && a.dueDate < today());
}

function addCollected(shift: Shift, method: TenderMethod, amount: number, asSale: boolean): Shift {
  return {
    ...shift, salesTotal: shift.salesTotal + (asSale ? amount : 0),
    cashSales: shift.cashSales + (method === 'cash' ? amount : 0),
    cardSales: shift.cardSales + (method === 'card' ? amount : 0),
    transferSales: shift.transferSales + (method === 'transfer' ? amount : 0)
  };
}

interface Ctx { companyId: string; branch: BranchKey; cashier: string }

async function stockProblem(ctx: Ctx, lines: CartLine[], allowNoStock?: boolean) {
  for (const l of lines) {
    const p = await repos.product.byId(ctx.companyId, l.productId);
    if (p && !p.service && !allowNoStock && l.qty > p.stock[ctx.branch]) return { productId: p.id, available: p.stock[ctx.branch] };
  }
  return null;
}

/* ---------------------------------- crédito --------------------------------- */

export interface SellOnCreditInput extends Ctx {
  customerId: string;
  lines: CartLine[];
  authorizedExcess?: boolean;
  authorizedUnlock?: boolean;
  allowNoStock?: boolean;
}

export type SellOnCreditResult =
  | { ok: true; sale: Sale; customer: Customer }
  | { ok: false; reason: 'empty' | 'shift_closed' | 'no_credit' | 'overdue' | 'blocked' | 'limit' }
  | { ok: false; reason: 'stock'; productId: string; available: number };

async function sellOnCreditTx(input: SellOnCreditInput, priced: PricedCart): Promise<SellOnCreditResult> {
  const { companyId, branch, lines } = input;
  if (!lines.length) return { ok: false, reason: 'empty' };
  const shift = await repos.shift.get(companyId, branch);
  if (!shift?.open) return { ok: false, reason: 'shift_closed' };
  const customer = await repos.customer.byId(companyId, input.customerId);
  if (!customer || !customer.creditLimit) return { ok: false, reason: 'no_credit' };
  if (customer.blocked && !input.authorizedUnlock) return { ok: false, reason: 'blocked' };
  const overdue = await isOverdue(companyId, customer.id);
  if (overdue && !input.authorizedUnlock) return { ok: false, reason: 'overdue' };
  const total = priced.total;
  const shares = priced.shares;
  const check = canSellOnCredit({ limit: customer.creditLimit, balance: customer.balance, overdue: false, blocked: false }, total);
  if (!check.ok && !input.authorizedExcess) return { ok: false, reason: 'limit' };
  const problem = await stockProblem(input, lines, input.allowNoStock);
  if (problem) return { ok: false, reason: 'stock', ...problem };

  const products = await Promise.all(lines.map((l) => repos.product.byId(companyId, l.productId)));
  if (products.some((p) => !p)) return { ok: false, reason: 'empty' };
  const folio = await repos.folio.next(companyId, branch, 'sale');
  const sale: Sale = {
    id: folio, companyId, branch, createdAt: new Date().toISOString(), customerId: customer.id, customerName: customer.name,
    rfc: customer.rfc, total, method: 'credit', methodLabel: customer.terms, status: 'Pendiente', shiftNumber: shift.number,
    lines: lines.map((l, i) => ({ productId: l.productId, name: products[i]?.name ?? l.productId, sku: products[i]?.sku ?? '', qty: l.qty, price: l.unitPrice, returned: 0, discount: shares[i] || undefined })),
    discount: priced.discount || undefined, creditPaid: 0, creditBalance: total, creditDue: addDays(termDays(customer.terms))
  };
  await repos.sale.save(sale);
  const updated = { ...customer, balance: customer.balance + total };
  await repos.customer.save(updated);
  for (const l of lines) {
    const p = products.find((x) => x?.id === l.productId);
    if (p && !p.service) await repos.product.adjustStock(companyId, branch, p.id, -l.qty);
  }
  await repos.shift.save({ ...shift, tickets: shift.tickets + 1, salesTotal: shift.salesTotal + total, creditSales: shift.creditSales + total });
  await enqueue({
    type: 'sale', companyId, idempotencyKey: `sale:${companyId}:${folio}`,
    payload: { saleId: folio, method: 'credit', customerId: customer.id, lines: lines.map((l) => ({ productId: l.productId, qty: l.qty })) }
  });
  return { ok: true, sale, customer: updated };
}

/* --------------------------------- apartados -------------------------------- */

export interface CreateLayawayInput extends Ctx {
  customerId: string;
  lines: CartLine[];
  deposit: number;
  method: TenderMethod;
  termDays?: number;
  dueDate?: string;
}

export type CreateLayawayResult =
  | { ok: true; layaway: Layaway }
  | { ok: false; reason: 'empty' | 'customer_required' | 'shift_closed' | 'exceeds' }
  | { ok: false; reason: 'deposit'; minimum: number }
  | { ok: false; reason: 'stock'; productId: string; available: number };

async function createLayawayTx(input: CreateLayawayInput, priced: PricedCart): Promise<CreateLayawayResult> {
  const { companyId, branch, lines } = input;
  if (!lines.length) return { ok: false, reason: 'empty' };
  if (input.customerId === 'public') return { ok: false, reason: 'customer_required' };
  const customer = await repos.customer.byId(companyId, input.customerId);
  if (!customer) return { ok: false, reason: 'customer_required' };
  const shift = await repos.shift.get(companyId, branch);
  if (!shift?.open) return { ok: false, reason: 'shift_closed' };
  const problem = await stockProblem(input, lines);
  if (problem) return { ok: false, reason: 'stock', ...problem };
  const total = priced.total;
  const shares = priced.shares;
  const minimum = minLayawayDeposit(total);
  if (input.deposit < minimum) return { ok: false, reason: 'deposit', minimum };
  if (input.deposit > total) return { ok: false, reason: 'exceeds' };

  const products = await Promise.all(lines.map((l) => repos.product.byId(companyId, l.productId)));
  const layaway: Layaway = {
    id: await repos.folio.next(companyId, branch, 'layaway'), companyId, branch, customerId: customer.id, customerName: customer.name,
    total, deposit: input.deposit, balance: total - input.deposit, method: input.method, methodLabel: METHOD_LABEL[input.method],
    dueDate: input.dueDate ?? addDays(input.termDays ?? 90), createdAt: new Date().toISOString(), status: 'Activo',
    lines: lines.map((l, i) => ({ productId: l.productId, name: products[i]?.name ?? l.productId, sku: products[i]?.sku ?? '', qty: l.qty, price: Math.round((l.qty * l.unitPrice - shares[i]) / l.qty) }))
  };
  await repos.layaway.save(layaway);
  for (const l of lines) {
    const p = products.find((x) => x?.id === l.productId);
    if (p && !p.service) await repos.product.adjustStock(companyId, branch, p.id, -l.qty); // reserva de inventario
  }
  await repos.shift.save(addCollected(shift, input.method, input.deposit, true));
  await enqueue({ type: 'payment', companyId, idempotencyKey: `layaway:${companyId}:${layaway.id}`, payload: { layawayId: layaway.id, deposit: input.deposit } });
  return { ok: true, layaway };
}

/* ----------------------------------- pagos ---------------------------------- */

export interface RegisterPaymentInput extends Ctx {
  targets: Array<{ kind: 'layaway' | 'credit'; id: string }>;
  amount: number;
  method: TenderMethod;
  note: string;
}

export type RegisterPaymentResult =
  | { ok: true; payments: Payment[] }
  | { ok: false; reason: 'shift_closed' | 'invalid_amount' | 'not_found' | 'exceeds' };

async function registerPaymentTx(input: RegisterPaymentInput): Promise<RegisterPaymentResult> {
  const { companyId, branch } = input;
  if (!(input.amount > 0)) return { ok: false, reason: 'invalid_amount' };
  const shift = await repos.shift.get(companyId, branch);
  if (!shift?.open) return { ok: false, reason: 'shift_closed' };
  const accounts = await openAccounts(companyId);
  const chosen = input.targets.map((t) => accounts.find((a) => a.kind === t.kind && a.id === t.id));
  if (!chosen.length || chosen.some((c) => !c)) return { ok: false, reason: 'not_found' };
  const found = chosen as Account[];
  const { allocations, unapplied } = allocatePayment(input.amount, found.map((a) => ({ id: a.id, balance: a.balance, dueDate: a.dueDate })));
  if (unapplied > 0) return { ok: false, reason: 'exceeds' };

  const payments: Payment[] = [];
  for (const al of allocations) {
    const acc = found.find((a) => a.id === al.id)!;
    if (acc.kind === 'layaway') {
      const l = (await repos.layaway.byId(companyId, acc.id))!;
      await repos.layaway.save({ ...l, balance: al.balanceAfter, status: al.balanceAfter === 0 ? 'Liquidado' : l.status });
    } else {
      const s = (await repos.sale.byId(companyId, acc.id))!;
      await repos.sale.save({ ...s, creditBalance: al.balanceAfter, creditPaid: (s.creditPaid ?? 0) + al.amount });
      const c = await repos.customer.byId(companyId, acc.customerId);
      if (c) await repos.customer.save({ ...c, balance: Math.max(0, c.balance - al.amount) });
    }
    const payment: Payment = {
      id: await repos.folio.next(companyId, branch, 'payment'), companyId, branch, type: acc.kind, targetId: acc.id,
      customerName: acc.customerName, amount: al.amount, method: input.method, methodLabel: METHOD_LABEL[input.method],
      balanceBefore: acc.balance, balanceAfter: al.balanceAfter, shiftNumber: shift.number, note: input.note,
      createdAt: new Date().toISOString()
    };
    await repos.payment.save(payment);
    payments.push(payment);
  }
  await repos.shift.save(addCollected(shift, input.method, input.amount, false)); // cobranza: el crédito/apartado ya contó como venta
  await enqueue({ type: 'payment', companyId, payload: { paymentIds: payments.map((p) => p.id), amount: input.amount } });
  return { ok: true, payments };
}

/** El precio con promociones se calcula antes de abrir la transacción: no necesita aislamiento y evita cerrarla en seco. */
export const sellOnCredit = async (input: SellOnCreditInput) => {
  const priced = await priceCart(input.companyId, input.lines);
  return atomic(() => sellOnCreditTx(input, priced));
};
export const createLayaway = async (input: CreateLayawayInput) => {
  const priced = await priceCart(input.companyId, input.lines);
  return atomic(() => createLayawayTx(input, priced));
};
export const registerPayment = (input: RegisterPaymentInput) => atomic(() => registerPaymentTx(input));
