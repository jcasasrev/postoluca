import { daysUntil } from '../domain/creditTerms';
import { allocatePayment } from '../domain/allocation';
import { canSellOnCredit } from '../domain/credit';
import { minLayawayDeposit } from '../domain/layaway';
import type { TenderMethod } from '../domain/payment';
import type { CartLine } from '../domain/types';
import { db } from './db';
import { enqueue } from './outbox';
import { atomic } from './tx';
import { priceCart, type PricedCart } from './pricing';
import { repos } from './repositories';
import type { BranchKey, Customer, Layaway, PayMethod, Payment, Sale, Shift } from './types';

const METHOD_LABEL: Record<PayMethod, string> = {
  cash: 'Efectivo', card: 'Tarjeta', transfer: 'Transferencia', mixed: 'Pago mixto', credit: 'Crédito', voucher: 'Saldo a favor', caja: 'Por cobrar en caja'
};

const addDays = (days: number) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
const today = () => new Date().toISOString().slice(0, 10);
export const termDays = (terms: string) => Number(terms.match(/\d+/)?.[0] ?? 30);

export interface Account {
  kind: 'layaway' | 'credit';
  id: string;
  /** Cuentas de la cartera del backend son de la empresa, sin sucursal. */
  branch?: BranchKey;
  source?: 'receivable';
  /** Id del documento en el servidor (solo cuentas de la cartera). */
  idmaeedo?: number | string;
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
  const [layaways, sales, receivables] = await Promise.all([
    repos.layaway.list(companyId), repos.sale.list(companyId), db.receivables.where('companyId').equals(companyId).toArray()
  ]);
  const out: Account[] = [];
  const saleById = new Map(sales.map((s) => [s.id, s]));
  // Un folio = una cuenta. La cartera del servidor manda; lo local con el mismo folio ya viene en ella.
  const seen = new Set<string>();
  for (const r of receivables) {
    seen.add(r.id);
    if (r.balance > 0) out.push({ kind: r.kind, source: 'receivable', id: r.id, customerId: r.customerId, customerName: r.customerName, total: r.total, paid: r.paid, balance: r.balance, dueDate: r.dueDate, createdAt: r.createdAt, idmaeedo: r.idmaeedo });
  }
  // Los folios de apartado (activos o no) nunca se repiten como crédito (su venta espejo comparte folio).
  const layawayIds = new Set(layaways.map((l) => l.id));
  for (const l of layaways) {
    if (seen.has(l.id)) continue;
    if (l.status === 'Activo' && l.balance > 0 && (!branch || l.branch === branch)) {
      // El apartado comparte folio con su venta espejo, que es la que guarda el IDMAEEDO del servidor.
      out.push({ kind: 'layaway', id: l.id, branch: l.branch, ...(saleById.get(l.id)?.idmaeedo !== undefined ? { idmaeedo: saleById.get(l.id)!.idmaeedo } : {}), customerId: l.customerId, customerName: l.customerName, total: l.total, paid: l.total - l.balance, balance: l.balance, dueDate: l.dueDate, createdAt: l.createdAt });
    }
  }
  for (const s of sales) {
    if (seen.has(s.id) || layawayIds.has(s.id)) continue;
    if (s.method === 'credit' && s.origin !== 'layaway' && (s.creditBalance ?? 0) > 0 && s.status !== 'Cancelado' && (!branch || s.branch === branch)) {
      out.push({ kind: 'credit', id: s.id, branch: s.branch, ...(s.idmaeedo !== undefined ? { idmaeedo: s.idmaeedo } : {}), customerId: s.customerId, customerName: s.customerName, total: s.total, paid: s.creditPaid ?? 0, balance: s.creditBalance ?? 0, dueDate: s.creditDue, createdAt: s.createdAt });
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

/** Banco (solo tarjeta) y referencia (tarjeta/transferencia) que se guardan en el pago. */
function payExtras(i: { method: TenderMethod; bank?: string; reference?: string }): Pick<Payment, 'bank' | 'reference'> {
  const reference = i.method === 'cash' ? undefined : i.reference?.trim() || undefined;
  return { ...(i.method === 'card' && i.bank ? { bank: i.bank } : {}), ...(reference ? { reference } : {}) };
}

/** Una fila de la outbox por cobranza (varios documentos): se graba en `POST /pagos/` en orden; la clave de idempotencia es el folio del primer pago. */
const enqueuePayments = (ps: Payment[], cashier: string, cashierCode?: string) =>
  enqueue({ type: 'payment', companyId: ps[0].companyId, idempotencyKey: `payment:${ps[0].companyId}:${ps[0].id}`, payload: { paymentIds: ps.map((p) => p.id), cashier, cashierCode } });

interface Ctx { companyId: string; branch: BranchKey; cashier: string; /** KOFU del cajero. */ cashierCode?: string }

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
    lines: lines.map((l, i) => ({ productId: l.productId, name: products[i]?.name ?? l.productId, sku: products[i]?.sku ?? '', qty: l.qty, price: l.unitPrice, returned: 0, discount: shares[i] || undefined, listPrice: l.listPrice, unit1: products[i]?.unit1, unit2: products[i]?.unit2, rludpr: products[i]?.rludpr, tipr: products[i]?.tipr })),
    discount: priced.discount || undefined, creditPaid: 0, creditBalance: total, creditDue: addDays(termDays(customer.terms)), creditDays: termDays(customer.terms), priceList: customer.priceList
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
    payload: { saleId: folio, branch, cashier: input.cashier, cashierCode: input.cashierCode, method: 'credit', customerId: customer.id, lines: lines.map((l) => ({ productId: l.productId, qty: l.qty })) }
  });
  return { ok: true, sale, customer: updated };
}

/* --------------------------------- apartados -------------------------------- */

export interface CreateLayawayInput extends Ctx {
  customerId: string;
  lines: CartLine[];
  deposit: number;
  method: TenderMethod;
  /** Institución bancaria (obligatoria con tarjeta) y referencia de la terminal o clave de rastreo del anticipo. */
  bank?: string; reference?: string;
  termDays?: number;
  dueDate?: string;
}

export type CreateLayawayResult =
  | { ok: true; layaway: Layaway }
  | { ok: false; reason: 'empty' | 'customer_required' | 'shift_closed' | 'exceeds' | 'bank_required' }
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
  if (input.method === 'card' && !input.bank) return { ok: false, reason: 'bank_required' };

  const products = await Promise.all(lines.map((l) => repos.product.byId(companyId, l.productId)));
  // El apartado ocupa un folio de venta (serie de la modalidad): es un documento facturable (PPD) y sus abonos llevan complemento de pago.
  const layaway: Layaway = {
    id: await repos.folio.next(companyId, branch, 'sale'), companyId, branch, customerId: customer.id, customerName: customer.name,
    total, deposit: input.deposit, balance: total - input.deposit, method: input.method, methodLabel: METHOD_LABEL[input.method],
    dueDate: input.dueDate ?? addDays(input.termDays ?? 90), createdAt: new Date().toISOString(), status: 'Activo',
    lines: lines.map((l, i) => ({ productId: l.productId, name: products[i]?.name ?? l.productId, sku: products[i]?.sku ?? '', qty: l.qty, price: Math.round((l.qty * l.unitPrice - shares[i]) / l.qty) }))
  };
  await repos.layaway.save(layaway);
  // Venta espejo con el mismo folio: Facturación la trata como una venta más; la cuenta por cobrar sigue siendo el apartado.
  await repos.sale.save({
    id: layaway.id, companyId, branch, createdAt: layaway.createdAt, customerId: customer.id, customerName: customer.name, rfc: customer.rfc,
    total, method: 'credit', methodLabel: 'Apartado', status: 'Pendiente', shiftNumber: shift.number, origin: 'layaway',
    payments: [{ method: input.method, amount: input.deposit, ...payExtras(input) }],
    lines: lines.map((l, i) => ({ productId: l.productId, name: products[i]?.name ?? l.productId, sku: products[i]?.sku ?? '', qty: l.qty, price: l.unitPrice, returned: 0, discount: shares[i] || undefined, listPrice: l.listPrice, unit1: products[i]?.unit1, unit2: products[i]?.unit2, rludpr: products[i]?.rludpr, tipr: products[i]?.tipr })),
    discount: priced.discount || undefined, creditPaid: input.deposit, creditBalance: layaway.balance, creditDue: layaway.dueDate,
    creditDays: input.dueDate ? daysUntil(input.dueDate) : input.termDays ?? 90, priceList: customer.priceList
  });
  // El anticipo es el primer pago del apartado (también se timbra en un complemento de pago).
  const anticipo: Payment = {
    id: await repos.folio.next(companyId, branch, 'payment'), companyId, branch, type: 'layaway', targetId: layaway.id, customerName: customer.name,
    amount: input.deposit, method: input.method, methodLabel: METHOD_LABEL[input.method], balanceBefore: total, balanceAfter: layaway.balance,
    shiftNumber: shift.number, note: 'Anticipo', createdAt: layaway.createdAt,
    customerId: customer.id, cashier: input.cashier, ...payExtras(input)
  };
  await repos.payment.save(anticipo);
  for (const l of lines) {
    const p = products.find((x) => x?.id === l.productId);
    if (p && !p.service) await repos.product.adjustStock(companyId, branch, p.id, -l.qty); // reserva de inventario
  }
  await repos.shift.save(addCollected(shift, input.method, input.deposit, true));
  // El apartado se graba como venta (mismo endpoint que contado y crédito; tipodoc APARTADO); el anticipo viaja dentro como su pago.
  await enqueue({
    type: 'sale', companyId, idempotencyKey: `sale:${companyId}:${layaway.id}`,
    payload: { saleId: layaway.id, branch, cashier: input.cashier, cashierCode: input.cashierCode, method: 'credit', customerId: customer.id, lines: lines.map((l) => ({ productId: l.productId, qty: l.qty })) }
  });
  return { ok: true, layaway };
}

/* ----------------------------------- pagos ---------------------------------- */

export interface RegisterPaymentInput extends Ctx {
  targets: Array<{ kind: 'layaway' | 'credit'; id: string }>;
  amount: number;
  method: TenderMethod;
  note: string;
  /** Institución bancaria (obligatoria con tarjeta) y referencia de la terminal o clave de rastreo. */
  bank?: string; reference?: string;
}

export type RegisterPaymentResult =
  | { ok: true; payments: Payment[] }
  | { ok: false; reason: 'shift_closed' | 'invalid_amount' | 'not_found' | 'exceeds' | 'bank_required' };

async function registerPaymentTx(input: RegisterPaymentInput): Promise<RegisterPaymentResult> {
  const { companyId, branch } = input;
  if (!(input.amount > 0)) return { ok: false, reason: 'invalid_amount' };
  if (input.method === 'card' && !input.bank) return { ok: false, reason: 'bank_required' };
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
    if (acc.source === 'receivable') {
      const r = (await db.receivables.get([companyId, acc.id]))!;
      await db.receivables.put({ ...r, balance: al.balanceAfter, paid: r.paid + al.amount });
      const c = await repos.customer.byId(companyId, acc.customerId);
      if (c) await repos.customer.save({ ...c, balance: Math.max(0, c.balance - al.amount) });
    } else if (acc.kind === 'layaway') {
      const l = (await repos.layaway.byId(companyId, acc.id))!;
      await repos.layaway.save({ ...l, balance: al.balanceAfter, status: al.balanceAfter === 0 ? 'Liquidado' : l.status });
      const mirror = await repos.sale.byId(companyId, l.id); // venta espejo del apartado (si existe)
      if (mirror?.origin === 'layaway') await repos.sale.save({ ...mirror, creditBalance: al.balanceAfter, creditPaid: (mirror.creditPaid ?? 0) + al.amount });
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
      createdAt: new Date().toISOString(), customerId: acc.customerId, cashier: input.cashier, ...(acc.idmaeedo !== undefined ? { idmaeedo: acc.idmaeedo } : {}), ...payExtras(input)
    };
    await repos.payment.save(payment);
    payments.push(payment);
  }
  await enqueuePayments(payments, input.cashier, input.cashierCode);
  await repos.shift.save(addCollected(shift, input.method, input.amount, false)); // cobranza: el crédito/apartado ya contó como venta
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
