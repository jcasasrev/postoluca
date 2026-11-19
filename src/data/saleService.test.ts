import { beforeAll, describe, expect, it } from 'vitest';
import { db } from './db';
import { repos } from './repositories';
import { seedIfEmpty } from './seed';
import { completeSale } from './saleService';

beforeAll(async () => {
  await seedIfEmpty();
});

const base = { companyId: 'bdc', branch: 'principal' as const, cashier: 'Ana Martínez', customerId: 'public' };

describe('completeSale', () => {
  it('registra venta, folio, stock, turno y outbox', async () => {
    const shiftBefore = (await repos.shift.get('bdc', 'principal'))!;
    const stockBefore = (await repos.product.byId('bdc', 'b1'))!.stock.principal;
    const r = await completeSale({
      ...base, lines: [{ productId: 'b1', qty: 2, unitPrice: 14900 }], payments: [{ method: 'cash', amount: 30000 }]
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.sale.id).toBe('T-001284');
    expect(r.sale.total).toBe(29800);
    expect(r.change).toBe(200);
    expect((await repos.sale.byId('bdc', 'T-001284'))?.lines[0].name).toBe('Cámara 29" Presta');
    expect((await repos.product.byId('bdc', 'b1'))!.stock.principal).toBe(stockBefore - 2);
    const shift = (await repos.shift.get('bdc', 'principal'))!;
    expect(shift.tickets).toBe(shiftBefore.tickets + 1);
    expect(shift.cashSales).toBe(shiftBefore.cashSales + 29800);
    const outbox = await db.outbox.toArray();
    expect(outbox).toHaveLength(1);
    expect(outbox[0].type).toBe('sale');
  });

  it('pago insuficiente no registra nada', async () => {
    const before = await db.sales.count();
    const r = await completeSale({ ...base, lines: [{ productId: 'b1', qty: 1, unitPrice: 14900 }], payments: [{ method: 'cash', amount: 100 }] });
    expect(r.ok).toBe(false);
    expect(await db.sales.count()).toBe(before);
  });

  it('turno cerrado bloquea la venta', async () => {
    const shift = (await repos.shift.get('bdc', 'alterno'))!;
    await repos.shift.save({ ...shift, open: false });
    const r = await completeSale({ ...base, branch: 'alterno', lines: [{ productId: 'b1', qty: 1, unitPrice: 14900 }], payments: [{ method: 'cash', amount: 14900 }] });
    expect(r).toMatchObject({ ok: false, reason: 'shift_closed' });
  });

  it('venta sin existencia deja stockBefore menor a la cantidad para que el sistema actual la rechace', async () => {
    const r = await completeSale({ ...base, allowNoStock: true, lines: [{ productId: 'b8', qty: 5, unitPrice: 278000 }], payments: [{ method: 'card', amount: 1390000, bank: 'BBVA' }] });
    expect(r.ok).toBe(true);
    const row = (await db.outbox.toArray()).at(-1)!;
    const payload = row.payload as { lines: Array<{ qty: number; stockBefore: number }> };
    expect(payload.lines[0].stockBefore).toBeLessThan(payload.lines[0].qty);
    expect((await repos.product.byId('bdc', 'b8'))!.stock.principal).toBe(0);
  });

  it('sin permiso de venta sin existencia se rechaza por stock', async () => {
    const r = await completeSale({ ...base, lines: [{ productId: 'b9', qty: 9, unitPrice: 1699000 }], payments: [{ method: 'card', amount: 15291000, bank: 'BBVA' }] });
    expect(r).toMatchObject({ ok: false, reason: 'stock' });
  });
});

describe('promociones', () => {
  it('aplica la promoción vigente: total con descuento, ticket y partidas prorrateadas', async () => {
    const r = await completeSale({ ...base, lines: [{ productId: 'b12', qty: 1, unitPrice: 82000 }], payments: [{ method: 'cash', amount: 65600 }] });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.sale.total).toBe(65600);
    expect(r.sale.discount).toBe(16400);
    expect(r.sale.lines[0]).toMatchObject({ price: 82000, discount: 16400 });
  });

  it('el pago se valida contra el total ya descontado', async () => {
    const r = await completeSale({ ...base, lines: [{ productId: 'b12', qty: 1, unitPrice: 82000 }], payments: [{ method: 'cash', amount: 65000 }] });
    expect(r).toMatchObject({ ok: false, reason: 'payment' });
  });

  it('una promoción de otra empresa no se aplica', async () => {
    const r = await completeSale({ ...base, lines: [{ productId: 'b11', qty: 1, unitPrice: 54000 }], payments: [{ method: 'cash', amount: 54000 }] });
    expect(r.ok && r.sale.discount).toBeFalsy();
  });
});
