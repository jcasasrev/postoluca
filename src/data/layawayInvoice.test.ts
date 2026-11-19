import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cancelInvoice, eligiblePayments, invoiceIndividual, issueGlobal, issuePayment } from './invoiceService';
import { createLayaway, openAccounts, registerPayment, sellOnCredit } from './creditService';
import { db } from './db';
import { repos } from './repositories';
import { seedIfEmpty } from './seed';
import { useConnection } from '../stores/connection';
import { buildCfdiXml } from '../domain/cfdiXml';
import { buildCfdiModel } from '../domain/cfdiPdf';
import { netTotal } from '../domain/returns';

const base = { companyId: 'bdc', branch: 'principal' as const, cashier: 'Ana' };
const fiscal = { rfc: 'RUFM900512Q3', name: 'María Fernanda Ruiz', cfdiUse: 'G03', payMethod: 'PPD', payForm: '99', email: 'maria@correo.mx' };
const lines = [{ productId: 'b6', qty: 1, unitPrice: 94500 }];

beforeAll(async () => { await seedIfEmpty(); });
beforeEach(() => useConnection.getState().setOnline(true));

async function newLayaway() {
  const r = await createLayaway({ ...base, customerId: 'c1', lines, deposit: 18900, method: 'cash', termDays: 90 });
  if (!r.ok) throw new Error(r.reason);
  return r.layaway;
}

describe('apartado con folio de venta', () => {
  it('toma el folio de venta, deja una venta espejo y registra el anticipo como pago', async () => {
    const l = await newLayaway();
    expect(l.id).toMatch(/^T-\d{6}$/);
    expect(await repos.sale.byId('bdc', l.id)).toMatchObject({ origin: 'layaway', method: 'credit', total: 94500, creditPaid: 18900, creditBalance: 75600, status: 'Pendiente' });
    const pays = (await repos.payment.list('bdc')).filter((p) => p.targetId === l.id);
    expect(pays).toHaveLength(1);
    expect(pays[0]).toMatchObject({ type: 'layaway', amount: 18900, balanceBefore: 94500, balanceAfter: 75600 });
  });

  it('la cuenta por cobrar no se duplica con la venta espejo y el abono actualiza ambas', async () => {
    const l = await newLayaway();
    expect((await openAccounts('bdc')).filter((a) => a.id === l.id)).toHaveLength(1);
    const p = await registerPayment({ ...base, targets: [{ kind: 'layaway', id: l.id }], amount: 10000, method: 'cash', note: '' });
    expect(p.ok).toBe(true);
    expect((await repos.layaway.byId('bdc', l.id))!.balance).toBe(65600);
    expect(await repos.sale.byId('bdc', l.id)).toMatchObject({ creditBalance: 65600, creditPaid: 28900 });
  });
});

describe('factura PPD y complementos de pago', () => {
  it('crédito y apartado solo se facturan en PPD con forma 99 y nunca entran a la global', async () => {
    const l = await newLayaway();
    expect(await invoiceIndividual({ ...base, saleId: l.id, ...fiscal, payMethod: 'PUE', payForm: '01' })).toMatchObject({ ok: false, reason: 'ppd_required' });
    const r = await invoiceIndividual({ ...base, saleId: l.id, ...fiscal });
    expect(r.ok && r.doc).toMatchObject({ kind: 'individual', total: 94500, payMethod: 'PPD', payForm: '99' });
    const g = await issueGlobal({ ...base, day: new Date().toLocaleDateString('sv-SE'), authorizedBy: 'Admin' });
    expect(g.ok && g.doc.saleIds.includes(l.id)).not.toBe(true);
  });

  it('antes de facturar no hay complementos; después son elegibles el anticipo y cada abono', async () => {
    const l = await newLayaway();
    expect((await eligiblePayments('bdc', 'principal')).filter((x) => x.sale.id === l.id)).toHaveLength(0);
    await invoiceIndividual({ ...base, saleId: l.id, ...fiscal });
    await registerPayment({ ...base, targets: [{ kind: 'layaway', id: l.id }], amount: 10000, method: 'card', bank: 'BBVA', note: '' });
    const pending = (await eligiblePayments('bdc', 'principal')).filter((x) => x.sale.id === l.id);
    expect(pending.map((x) => x.payment.amount)).toEqual([18900, 10000]);
  });

  it('timbra un complemento por abono con parcialidad consecutiva y no lo repite', async () => {
    const l = await newLayaway();
    await invoiceIndividual({ ...base, saleId: l.id, ...fiscal });
    await registerPayment({ ...base, targets: [{ kind: 'layaway', id: l.id }], amount: 10000, method: 'transfer', note: '' });
    const [first, second] = (await eligiblePayments('bdc', 'principal')).filter((x) => x.sale.id === l.id);
    useConnection.getState().setOnline(false);
    expect(await issuePayment({ ...base, paymentId: first.payment.id })).toMatchObject({ ok: false, reason: 'offline' });
    useConnection.getState().setOnline(true);
    const a = await issuePayment({ ...base, paymentId: first.payment.id });
    const b = await issuePayment({ ...base, paymentId: second.payment.id });
    expect(a.ok && a.doc).toMatchObject({ kind: 'payment', total: 18900, installment: 1, relatedTo: first.invoice.id, paymentIds: [first.payment.id] });
    expect(b.ok && b.doc).toMatchObject({ installment: 2, total: 10000 });
    expect(await issuePayment({ ...base, paymentId: first.payment.id })).toMatchObject({ ok: false, reason: 'already_issued' });
    expect((await eligiblePayments('bdc', 'principal')).filter((x) => x.sale.id === l.id)).toHaveLength(0);
  });

  it('el abono de una venta a crédito también usa el complemento', async () => {
    const c = await sellOnCredit({ ...base, customerId: 'c2', lines: [{ productId: 'b1', qty: 1, unitPrice: 14900 }] });
    if (!c.ok) throw new Error(c.reason);
    await invoiceIndividual({ ...base, saleId: c.sale.id, ...fiscal });
    await registerPayment({ ...base, targets: [{ kind: 'credit', id: c.sale.id }], amount: 5000, method: 'cash', note: '' });
    expect((await eligiblePayments('bdc', 'principal')).filter((x) => x.sale.id === c.sale.id).map((x) => x.payment.amount)).toEqual([5000]);
  });

  it('no se cancela la factura con complementos vigentes; al cancelar el complemento se libera el abono', async () => {
    const l = await newLayaway();
    const inv = await invoiceIndividual({ ...base, saleId: l.id, ...fiscal });
    if (!inv.ok) throw new Error(inv.reason);
    const pay = (await eligiblePayments('bdc', 'principal')).find((x) => x.sale.id === l.id)!;
    const comp = await issuePayment({ ...base, paymentId: pay.payment.id });
    if (!comp.ok) throw new Error(comp.reason);
    expect(await cancelInvoice({ companyId: 'bdc', invoiceId: inv.doc.id, authorizedBy: 'Admin' })).toMatchObject({ ok: false, reason: 'has_payments' });
    expect(await cancelInvoice({ companyId: 'bdc', invoiceId: comp.doc.id, authorizedBy: 'Admin' })).toMatchObject({ ok: true });
    expect((await eligiblePayments('bdc', 'principal')).some((x) => x.payment.id === pay.payment.id)).toBe(true);
  });

  it('el XML del complemento es tipo P con total 0 y su documento relacionado', async () => {
    const l = await newLayaway();
    const inv = await invoiceIndividual({ ...base, saleId: l.id, ...fiscal });
    if (!inv.ok) throw new Error(inv.reason);
    const pay = (await eligiblePayments('bdc', 'principal')).find((x) => x.sale.id === l.id)!;
    const comp = await issuePayment({ ...base, paymentId: pay.payment.id });
    if (!comp.ok) throw new Error(comp.reason);
    const company = (await db.companies.get('bdc'))!;
    const m = buildCfdiModel({
      doc: comp.doc, company, branchName: 'Sucursal', sales: [], netTotal,
      paymentOf: { createdAt: pay.payment.createdAt, method: pay.payment.method, amount: pay.payment.amount, balanceBefore: pay.payment.balanceBefore, balanceAfter: pay.payment.balanceAfter, invoice: { id: inv.doc.id, uuid: inv.doc.uuid, payMethod: 'PPD' } }
    });
    const xml = buildCfdiXml(m);
    expect(xml).toContain('TipoDeComprobante="P"');
    expect(xml).toContain('Total="0.00"');
    expect(xml).toContain('UsoCFDI="CP01"');
    expect(xml).toContain('pago20:DoctoRelacionado');
    expect(xml).toContain(`IdDocumento="${inv.doc.uuid}"`);
    expect(xml).toContain('ImpSaldoAnt="945.00"');
    expect(xml).toContain('ImpSaldoInsoluto="756.00"');
    expect(xml).not.toContain('<cfdi:Impuestos TotalImpuestosTrasladados');
  });
});
