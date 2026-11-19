import { eligibleForGlobal, globalInvoiceHeader } from '../domain/invoicing';
import { atomic } from './tx';
import { dayKey, filterSales } from '../domain/reports';
import { netTotal } from '../domain/returns';
import { useConnection } from '../stores/connection';
import { enqueue } from './outbox';
import { repos } from './repositories';
import type { BranchKey, InvoiceDoc, Payment, Sale } from './types';

/** El timbrado real lo hace el sistema actual (AGENTS.md §5.2); aquí solo se simula su resultado. */
const fakeUuid = () =>
  Array.from({ length: 3 }, () => Math.floor(Math.random() * 0x10000).toString(16).toUpperCase().padStart(4, '0')).join('-');

const RFC = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{2,3}$/;
const online = () => useConnection.getState().online;

export interface IndividualInput {
  companyId: string;
  branch: BranchKey;
  saleId: string;
  rfc: string;
  name: string;
  cfdiUse: string;
  payMethod?: string;
  payForm?: string;
  email: string;
}

export type IndividualResult =
  | { ok: true; doc: InvoiceDoc }
  | { ok: false; reason: 'offline' | 'invalid_rfc' | 'cfdi_use_required' | 'pay_method_required' | 'pay_form_required' | 'email_required' | 'not_found' | 'not_invoiceable' | 'ppd_required' };

async function invoiceIndividualTx(input: IndividualInput): Promise<IndividualResult> {
  if (!online()) return { ok: false, reason: 'offline' };
  const rfc = input.rfc.trim().toUpperCase();
  if (!RFC.test(rfc)) return { ok: false, reason: 'invalid_rfc' };
  if (!input.cfdiUse) return { ok: false, reason: 'cfdi_use_required' };
  if (input.payMethod !== undefined && !input.payMethod) return { ok: false, reason: 'pay_method_required' };
  if (input.payForm !== undefined && !input.payForm) return { ok: false, reason: 'pay_form_required' };
  if (!/^\S+@\S+\.\S+$/.test(input.email)) return { ok: false, reason: 'email_required' };
  const sale = await repos.sale.byId(input.companyId, input.saleId);
  if (!sale) return { ok: false, reason: 'not_found' };
  if (sale.status !== 'Pendiente' || netTotal(sale) <= 0) return { ok: false, reason: 'not_invoiceable' };
  // Crédito y apartado se facturan a plazos: PPD, forma de pago «por definir»; los abonos se amparan con complementos de pago.
  if (sale.method === 'credit' && (input.payMethod !== 'PPD' || input.payForm !== '99')) return { ok: false, reason: 'ppd_required' };

  const doc: InvoiceDoc = {
    id: await repos.folio.next(input.companyId, input.branch, 'invoice'), companyId: input.companyId, branch: input.branch,
    kind: 'individual', saleIds: [sale.id], uuid: fakeUuid(), total: netTotal(sale), createdAt: new Date().toISOString(),
    rfc, name: input.name, cfdiUse: input.cfdiUse, payMethod: input.payMethod, payForm: input.payForm, email: input.email
  };
  await repos.invoice.save(doc);
  await repos.sale.save({ ...sale, status: 'Facturado' });
  await enqueue({ type: 'sale', companyId: input.companyId, payload: { invoiceId: doc.id, saleId: sale.id } });
  return { ok: true, doc };
}

/** Tickets de público en general del día/sucursal que entrarían a la factura global. */
export async function eligibleTickets(companyId: string, branch: BranchKey, day: string): Promise<Sale[]> {
  const sales = filterSales(await repos.sale.list(companyId), { companyId, branch, day });
  return eligibleForGlobal(sales).filter((s) => s.customerId === 'public' && netTotal(s) > 0);
}

export interface GlobalInput { companyId: string; branch: BranchKey; day: string; authorizedBy: string }

export type GlobalResult =
  | { ok: true; doc: InvoiceDoc; header: ReturnType<typeof globalInvoiceHeader> }
  | { ok: false; reason: 'offline' | 'authorization_required' | 'already_issued' | 'nothing_to_invoice' };

/** Una sola factura global por empresa, sucursal y día. */
async function issueGlobalTx(input: GlobalInput): Promise<GlobalResult> {
  if (!online()) return { ok: false, reason: 'offline' };
  if (!input.authorizedBy.trim()) return { ok: false, reason: 'authorization_required' };
  const existing = (await repos.invoice.listByBranch(input.companyId, input.branch))
    .some((d) => d.kind === 'global' && d.day === input.day && !d.cancelled);
  if (existing) return { ok: false, reason: 'already_issued' };
  const tickets = await eligibleTickets(input.companyId, input.branch, input.day);
  if (!tickets.length) return { ok: false, reason: 'nothing_to_invoice' };

  const header = globalInvoiceHeader();
  const doc: InvoiceDoc = {
    id: await repos.folio.next(input.companyId, input.branch, 'invoice'), companyId: input.companyId, branch: input.branch,
    kind: 'global', saleIds: tickets.map((t) => t.id), uuid: fakeUuid(), total: tickets.reduce((s, t) => s + netTotal(t), 0),
    createdAt: new Date().toISOString(), rfc: header.rfc, name: header.name, cfdiUse: header.cfdiUse, day: input.day
  };
  await repos.invoice.save(doc);
  for (const t of tickets) await repos.sale.save({ ...t, status: 'Global' });
  await enqueue({ type: 'sale', companyId: input.companyId, payload: { invoiceId: doc.id, global: true } });
  return { ok: true, doc, header };
}

/** Abono (crédito o apartado) de una venta con factura PPD vigente que aún no tiene complemento de pago. */
export interface PendingPayment { payment: Payment; sale: Sale; invoice: InvoiceDoc }

async function activeInvoiceOf(companyId: string, branch: BranchKey, saleId: string): Promise<InvoiceDoc | undefined> {
  return (await repos.invoice.listByBranch(companyId, branch)).find((d) => d.kind === 'individual' && !d.cancelled && d.saleIds.includes(saleId));
}

export async function eligiblePayments(companyId: string, branch: BranchKey): Promise<PendingPayment[]> {
  const [payments, docs] = await Promise.all([repos.payment.list(companyId), repos.invoice.listByBranch(companyId, branch)]);
  const covered = new Set(docs.filter((d) => d.kind === 'payment' && !d.cancelled).flatMap((d) => d.paymentIds ?? []));
  const out: PendingPayment[] = [];
  for (const p of payments) {
    if (p.branch !== branch || covered.has(p.id)) continue;
    const sale = await repos.sale.byId(companyId, p.targetId);
    if (!sale || sale.method !== 'credit') continue;
    const invoice = docs.find((d) => d.kind === 'individual' && !d.cancelled && d.saleIds.includes(sale.id));
    if (invoice) out.push({ payment: p, sale, invoice });
  }
  return out.sort((a, b) => a.payment.createdAt.localeCompare(b.payment.createdAt));
}

export interface IssuePaymentInput { companyId: string; branch: BranchKey; paymentId: string }
export type IssuePaymentResult =
  | { ok: true; doc: InvoiceDoc }
  | { ok: false; reason: 'offline' | 'not_found' | 'not_invoiced' | 'already_issued' };

/** Complemento de pago (CFDI tipo P) de un abono, ligado a la factura PPD de la venta. Uno por abono. */
async function issuePaymentTx(input: IssuePaymentInput): Promise<IssuePaymentResult> {
  if (!online()) return { ok: false, reason: 'offline' };
  const payment = await repos.payment.byId(input.companyId, input.paymentId);
  if (!payment) return { ok: false, reason: 'not_found' };
  const docs = await repos.invoice.listByBranch(input.companyId, input.branch);
  if (docs.some((d) => d.kind === 'payment' && !d.cancelled && d.paymentIds?.includes(payment.id))) return { ok: false, reason: 'already_issued' };
  const invoice = await activeInvoiceOf(input.companyId, input.branch, payment.targetId);
  if (!invoice) return { ok: false, reason: 'not_invoiced' };
  const installment = docs.filter((d) => d.kind === 'payment' && !d.cancelled && d.relatedTo === invoice.id).length + 1;
  const doc: InvoiceDoc = {
    id: await repos.folio.next(input.companyId, input.branch, 'invoice'), companyId: input.companyId, branch: input.branch,
    kind: 'payment', saleIds: [payment.targetId], uuid: fakeUuid(), total: payment.amount, createdAt: new Date().toISOString(),
    rfc: invoice.rfc, name: invoice.name, cfdiUse: 'CP01', payMethod: invoice.payMethod, payForm: undefined, email: invoice.email,
    relatedTo: invoice.id, paymentIds: [payment.id], installment
  };
  await repos.invoice.save(doc);
  await enqueue({ type: 'invoice', companyId: input.companyId, payload: { action: 'payment', invoiceId: doc.id, relatedTo: invoice.id, paymentId: payment.id } });
  return { ok: true, doc };
}

export interface CancelInput { companyId: string; invoiceId: string; authorizedBy: string }

export type CancelResult =
  | { ok: true; creditNote: InvoiceDoc }
  | { ok: false; reason: 'offline' | 'authorization_required' | 'not_found' | 'already_cancelled' | 'has_payments' };

/** La cancelación se documenta con nota de crédito (CFDI de egreso) y libera los tickets. */
async function cancelInvoiceTx(input: CancelInput): Promise<CancelResult> {
  if (!online()) return { ok: false, reason: 'offline' };
  if (!input.authorizedBy.trim()) return { ok: false, reason: 'authorization_required' };
  const doc = await repos.invoice.byId(input.companyId, input.invoiceId);
  if (!doc || doc.kind === 'credit_note') return { ok: false, reason: 'not_found' };
  if (doc.cancelled) return { ok: false, reason: 'already_cancelled' };
  // Una factura PPD con complementos vigentes no se cancela hasta cancelar esos complementos.
  if (doc.kind !== 'payment' && (await repos.invoice.listByBranch(input.companyId, doc.branch)).some((d) => d.kind === 'payment' && !d.cancelled && d.relatedTo === doc.id)) return { ok: false, reason: 'has_payments' };
  if (doc.kind === 'payment') { // el complemento se cancela solo (sin nota de crédito) y libera el abono
    await repos.invoice.save({ ...doc, cancelled: true });
    return { ok: true, creditNote: doc };
  }

  const creditNote: InvoiceDoc = {
    id: await repos.folio.next(input.companyId, doc.branch, 'invoice'), companyId: input.companyId, branch: doc.branch,
    kind: 'credit_note', saleIds: doc.saleIds, uuid: fakeUuid(), total: doc.total, createdAt: new Date().toISOString(),
    rfc: doc.rfc, relatedTo: doc.id
  };
  await repos.invoice.save(creditNote);
  await repos.invoice.save({ ...doc, cancelled: true });
  for (const id of doc.saleIds) {
    const s = await repos.sale.byId(input.companyId, id);
    if (s) await repos.sale.save({ ...s, status: 'Pendiente' });
  }
  return { ok: true, creditNote };
}

export { dayKey };

export const invoiceIndividual = (...a: Parameters<typeof invoiceIndividualTx>) => atomic(() => invoiceIndividualTx(...a));
export const issuePayment = (...a: Parameters<typeof issuePaymentTx>) => atomic(() => issuePaymentTx(...a));
export const issueGlobal = (...a: Parameters<typeof issueGlobalTx>) => atomic(() => issueGlobalTx(...a));
export const cancelInvoice = (...a: Parameters<typeof cancelInvoiceTx>) => atomic(async () => {
  const r = await cancelInvoiceTx(...a);
  if (r.ok) await enqueue({ type: 'invoice', companyId: a[0].companyId, payload: { action: 'cancel', invoiceId: a[0].invoiceId, creditNote: r.creditNote.id } });
  return r;
});
