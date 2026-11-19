import { beforeAll, describe, expect, it } from 'vitest';
import { db } from './db';
import { listCredits } from './credits';
import { registerReturn } from './returnService';
import { cancelRejectedSale, completeSale } from './saleService';
import { devolucionBody } from '../api/devolucionBody';
import { ventaBody } from '../api/ventaBody';
import { repos } from './repositories';
import { seedIfEmpty } from './seed';

const base = { companyId: 'bdc', branch: 'principal' as const, cashier: 'Ana', cashierCode: 'JCR' };
const ctx = { kosu: '101', kobo: '101', caja: 'C01', modalidad: 'X01', cajero: 'Ana', kofu: 'JCR' };

beforeAll(async () => { await seedIfEmpty(); });

async function returnToCredit(saleId = 'T-001281', productId = 'b1', qty = 1) {
  const r = await registerReturn({ ...base, reason: 'cambio de modelo', authorizedBy: 'G', saleId, requested: [{ productId, qty }], resolution: 'credit', refundMethod: 'cash', restock: true });
  if (!r.ok) throw new Error(r.reason);
  return r.doc;
}

describe('saldo a favor de una devolución', () => {
  it('no mueve caja y deja el saldo al cliente; público en general no puede', async () => {
    const shift = (await repos.shift.get('bdc', 'principal'))!;
    const doc = await returnToCredit();
    expect(doc.credit).toMatchObject({ customerId: 'c1', amount: 14900, remaining: 14900 });
    expect((await repos.shift.get('bdc', 'principal'))!.cashRefunds).toBe(shift.cashRefunds);
    const pub = await registerReturn({ ...base, reason: 'x', authorizedBy: 'G', saleId: 'T-001280', requested: [{ productId: (await repos.sale.byId('bdc', 'T-001280'))!.lines[0].productId, qty: 1 }], resolution: 'credit', refundMethod: 'cash', restock: false });
    expect(pub).toMatchObject({ ok: false, reason: 'invalid' });
    const body = devolucionBody(doc, ctx);
    expect(body).toMatchObject({ resolucion: 'SALDO_A_FAVOR', saldoafavor: { monto: 149 }, liquidacion: { tipo: 'SALDO_A_FAVOR', monto: 149 } });
  });

  it('50 → 70: el saldo paga parte de la nueva venta y solo se cobra la diferencia', async () => {
    const doc = (await listCredits('bdc', 'c1'))[0]!;
    const r = await completeSale({ ...base, customerId: 'c1', lines: [{ productId: 'b1', qty: 2, unitPrice: 14900 }],
      payments: [{ method: 'voucher', amount: doc.credit!.remaining, voucherId: doc.id }, { method: 'cash', amount: 15000 }] });
    expect(r).toMatchObject({ ok: true, change: 100 });
    if (!r.ok) return;
    expect((await repos.return.byId('bdc', doc.id))!.credit!.remaining).toBe(0);
    expect(await listCredits('bdc', 'c1')).toHaveLength(0);
    expect((await repos.shift.get('bdc', 'principal'))!.voucherSales).toBe(14900);
    expect(ventaBody(r.sale, ctx).pagos[0]).toMatchObject({ tidp: 'NCV', forma: 'NCV', monto: 149, documento: doc.id });
  });

  it('otro cliente, público, saldo insuficiente, doble uso y vencido se rechazan', async () => {
    const doc = await returnToCredit('T-001279', 'b4');
    const price = doc.credit!.remaining;
    const line = { productId: 'b4', qty: 1, unitPrice: price };
    const pay = [{ method: 'voucher' as const, amount: price, voucherId: doc.id }];
    expect(await completeSale({ ...base, customerId: 'c1', lines: [line], payments: pay })).toMatchObject({ ok: false, reason: 'payment' });
    expect(await completeSale({ ...base, customerId: 'public', lines: [line], payments: pay })).toMatchObject({ ok: false, reason: 'payment' });
    expect(await completeSale({ ...base, customerId: 'c3', lines: [{ ...line, qty: 2 }], payments: [{ method: 'voucher', amount: price * 2, voucherId: doc.id }] })).toMatchObject({ ok: false, reason: 'payment' });
    expect(await completeSale({ ...base, customerId: 'c3', lines: [line], payments: pay })).toMatchObject({ ok: true });
    expect(await completeSale({ ...base, customerId: 'c3', lines: [line], payments: pay })).toMatchObject({ ok: false, reason: 'payment' }); // ya se usó
    const old = await returnToCredit('T-001279', 'b4');
    await repos.return.save({ ...old, credit: { ...old.credit!, expiresAt: '2020-01-01' } });
    expect((await listCredits('bdc', 'c3')).some((d) => d.id === old.id)).toBe(false);
  });

  it('cancelar la venta rechazada devuelve el saldo', async () => {
    const doc = await returnToCredit('T-001279', 'b4');
    const price = doc.credit!.remaining;
    const r = await completeSale({ ...base, customerId: 'c3', lines: [{ productId: 'b4', qty: 1, unitPrice: price }], payments: [{ method: 'voucher', amount: price, voucherId: doc.id }] });
    if (!r.ok) throw new Error(r.reason);
    expect((await repos.return.byId('bdc', doc.id))!.credit!.remaining).toBe(0);
    const row = (await db.outbox.toArray()).find((o) => (o.payload as { saleId?: string }).saleId === r.sale.id)!;
    expect(await cancelRejectedSale(row.id, 'Gerente')).toMatchObject({ ok: true });
    expect((await repos.return.byId('bdc', doc.id))!.credit!.remaining).toBe(price);
  });
});
