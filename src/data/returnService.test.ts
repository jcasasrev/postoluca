import { beforeAll, describe, expect, it } from 'vitest';
import { db } from './db';
import { repos } from './repositories';
import { registerReturn } from './returnService';
import { seedIfEmpty } from './seed';

beforeAll(async () => {
  await seedIfEmpty();
});

const base = { companyId: 'bdc', branch: 'principal' as const, reason: 'defectuoso', authorizedBy: 'G. Salas' };

describe('registerReturn', () => {
  it('devolución parcial en efectivo: actualiza ticket, stock, caja y outbox', async () => {
    const stock = (await repos.product.byId('bdc', 'b1'))!.stock.principal;
    const shift = (await repos.shift.get('bdc', 'principal'))!;
    const r = await registerReturn({
      ...base, saleId: 'T-001281', requested: [{ productId: 'b1', qty: 1 }], resolution: 'refund', refundMethod: 'cash', restock: true
    });
    expect(r).toMatchObject({ ok: true, settlement: { kind: 'refund', amount: 14900 } });
    expect(r.ok && r.doc.id).toBe('DV-0001');
    expect((await repos.sale.byId('bdc', 'T-001281'))!.lines[0].returned).toBe(1);
    expect((await repos.product.byId('bdc', 'b1'))!.stock.principal).toBe(stock + 1);
    expect((await repos.shift.get('bdc', 'principal'))!.cashRefunds).toBe(shift.cashRefunds + 14900);
    expect((await db.outbox.toArray()).some((o) => o.type === 'return')).toBe(true);
  });

  it('no permite devolver más de lo disponible ni repetir una devolución completa', async () => {
    const tooMany = await registerReturn({ ...base, saleId: 'T-001281', requested: [{ productId: 'b1', qty: 2 }], resolution: 'refund', refundMethod: 'cash', restock: true });
    expect(tooMany).toMatchObject({ ok: false, reason: 'invalid' });
    const rest = await registerReturn({ ...base, saleId: 'T-001281', requested: [{ productId: 'b1', qty: 1 }, { productId: 'b5', qty: 1 }], resolution: 'refund', refundMethod: 'cash', restock: true });
    expect(rest.ok).toBe(true);
    const again = await registerReturn({ ...base, saleId: 'T-001281', requested: [{ productId: 'b5', qty: 1 }], resolution: 'refund', refundMethod: 'cash', restock: true });
    expect(again).toMatchObject({ ok: false, reason: 'invalid' });
  });

  it('exige autorización de encargado', async () => {
    const r = await registerReturn({ ...base, authorizedBy: '', saleId: 'T-001279', requested: [{ productId: 'b10', qty: 1 }], resolution: 'refund', refundMethod: 'transfer', restock: true });
    expect(r).toMatchObject({ ok: false, reason: 'authorization_required' });
  });

  it('un ticket facturado marca nota de crédito requerida', async () => {
    const r = await registerReturn({ ...base, saleId: 'T-001283', requested: [{ productId: 'b2', qty: 1 }], resolution: 'refund', refundMethod: 'card', restock: false });
    expect(r.ok && r.doc.creditNoteRequired).toBe(true);
  });

  it('sin reintegrar al inventario el stock no cambia', async () => {
    const before = (await repos.product.byId('bdc', 'b7'))!.stock.principal;
    await registerReturn({ ...base, saleId: 'T-001283', requested: [{ productId: 'b7', qty: 1 }], resolution: 'refund', refundMethod: 'card', restock: false });
    expect((await repos.product.byId('bdc', 'b7'))!.stock.principal).toBe(before);
  });

  it('cambio de mercancía descuenta el producto nuevo y devuelve la diferencia', async () => {
    const stockNew = (await repos.product.byId('bdc', 'b1'))!.stock.principal;
    const r = await registerReturn({
      ...base, saleId: 'T-001279', requested: [{ productId: 'b10', qty: 1 }], resolution: 'exchange',
      refundMethod: 'cash', restock: true, exchange: [{ productId: 'b1', qty: 1 }]
    });
    expect(r).toMatchObject({ ok: true, settlement: { kind: 'refund', amount: 54100 } });
    expect((await repos.product.byId('bdc', 'b1'))!.stock.principal).toBe(stockNew - 1);
  });

  it('el cambio sin existencia del producto nuevo se rechaza', async () => {
    const r = await registerReturn({
      ...base, saleId: 'T-001279', requested: [{ productId: 'b10', qty: 1 }], resolution: 'exchange',
      refundMethod: 'cash', restock: true, exchange: [{ productId: 'b9', qty: 50 }]
    });
    expect(r).toMatchObject({ ok: false, reason: 'stock' });
  });

  it('turno cerrado bloquea devoluciones con reembolso en efectivo', async () => {
    const shift = (await repos.shift.get('bdc', 'principal'))!;
    await repos.shift.save({ ...shift, open: false });
    const r = await registerReturn({ ...base, saleId: 'T-001279', requested: [{ productId: 'b4', qty: 1 }], resolution: 'refund', refundMethod: 'cash', restock: true });
    expect(r).toMatchObject({ ok: false, reason: 'shift_closed' });
  });

  it('ticket inexistente', async () => {
    const r = await registerReturn({ ...base, saleId: 'T-999999', requested: [{ productId: 'b1', qty: 1 }], resolution: 'refund', refundMethod: 'cash', restock: true });
    expect(r).toMatchObject({ ok: false, reason: 'not_found' });
  });
});
