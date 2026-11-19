import { beforeAll, describe, expect, it } from 'vitest';
import { registerPayment } from './creditService';
import { db } from './db';
import { repos } from './repositories';
import { registerReturn } from './returnService';
import { cancelRejectedSale, completeSale } from './saleService';
import { seedIfEmpty } from './seed';

beforeAll(async () => {
  await seedIfEmpty();
});

const base = { companyId: 'bdc', branch: 'principal' as const, cashier: 'Ana Martínez', customerId: 'public' };
const auth = { reason: 'x', authorizedBy: 'G' };

describe('C1 folios por sucursal sin colisión', () => {
  it('facturas y ventas de sucursales distintas nunca comparten id', async () => {
    const a = await repos.folio.next('bdc', 'principal', 'invoice');
    const b = await repos.folio.next('bdc', 'alterno', 'invoice');
    expect(a).not.toBe(b);
    expect(b).toMatch(/^A2-/);
    expect(await repos.folio.next('bdc', 'alterno', 'sale')).toMatch(/^T2-/);
  });
});

describe('C2/I3 descuento solo en la partida con promoción', () => {
  const mixed = [{ productId: 'b12', qty: 1, unitPrice: 82000 }, { productId: 'b2', qty: 1, unitPrice: 68900 }];

  it('la devolución reembolsa lo realmente pagado por la partida', async () => {
    const r = await completeSale({ ...base, lines: mixed, payments: [{ method: 'cash', amount: 134500 }] });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.sale.lines.find((l) => l.productId === 'b12')).toMatchObject({ price: 82000, discount: 16400 });
    expect(r.sale.lines.find((l) => l.productId === 'b2')!.discount ?? 0).toBe(0);
    const ret = await registerReturn({
      ...base, ...auth, saleId: r.sale.id, requested: [{ productId: 'b12', qty: 1 }], resolution: 'refund', refundMethod: 'cash', restock: true
    });
    expect(ret).toMatchObject({ ok: true, settlement: { kind: 'refund', amount: 65600 } });
  });
});

describe('C4 integridad de la venta', () => {
  it('rechaza partidas de otra empresa y totales en cero', async () => {
    expect(await completeSale({ ...base, lines: [{ productId: 'r1', qty: 1, unitPrice: 18900 }], payments: [{ method: 'cash', amount: 18900 }] }))
      .toMatchObject({ ok: false, reason: 'unknown_product' });
    expect(await completeSale({ ...base, lines: [{ productId: 'b3', qty: 1, unitPrice: 0 }], payments: [{ method: 'cash', amount: 100 }] }))
      .toMatchObject({ ok: false, reason: 'payment' });
  });
});

describe('I8 resolver una venta rechazada', () => {
  it('cancelar revierte inventario y turno y deja la operación resuelta', async () => {
    const shiftBefore = (await repos.shift.get('bdc', 'principal'))!;
    const stockBefore = (await repos.product.byId('bdc', 'b5'))!.stock.principal;
    const r = await completeSale({ ...base, lines: [{ productId: 'b5', qty: 2, unitPrice: 124900 }], payments: [{ method: 'card', amount: 249800, bank: 'BBVA' }] });
    if (!r.ok) throw new Error('venta');
    const row = (await db.outbox.toArray()).find((o) => (o.payload as { saleId?: string }).saleId === r.sale.id)!;
    expect(await cancelRejectedSale(row.id, '')).toMatchObject({ ok: false, reason: 'authorization_required' });
    expect((await cancelRejectedSale(row.id, 'Gerente')).ok).toBe(true);
    expect((await repos.sale.byId('bdc', r.sale.id))!.status).toBe('Cancelado');
    expect((await repos.product.byId('bdc', 'b5'))!.stock.principal).toBe(stockBefore);
    const after = (await repos.shift.get('bdc', 'principal'))!;
    expect(after.salesTotal).toBe(shiftBefore.salesTotal);
    expect(after.cardSales).toBe(shiftBefore.cardSales);
    expect((await db.outbox.get(row.id))!.status).toBe('cancelled');
  });
});

describe('C3/I4 devoluciones de crédito y cambios con tarjeta', () => {
  it('devolver una venta a crédito baja la deuda y no saca efectivo', async () => {
    const shift = (await repos.shift.get('bdc', 'principal'))!;
    const cust = (await repos.customer.byId('bdc', 'c4'))!;
    const r = await registerReturn({ ...base, ...auth, saleId: 'T-001275', requested: [{ productId: 'b3', qty: 1 }], resolution: 'refund', refundMethod: 'cash', restock: false });
    expect(r.ok).toBe(true);
    expect((await repos.sale.byId('bdc', 'T-001275'))!.creditBalance).toBe(0);
    expect((await repos.customer.byId('bdc', 'c4'))!.balance).toBe(cust.balance - 50000);
    expect((await repos.shift.get('bdc', 'principal'))!.cashRefunds).toBe(shift.cashRefunds);
  });

  it('la diferencia cobrada con tarjeta suma a tarjeta y no a efectivo', async () => {
    const shift = (await repos.shift.get('bdc', 'principal'))!;
    const r = await registerReturn({
      ...base, ...auth, saleId: 'T-001283', requested: [{ productId: 'b3', qty: 1 }], resolution: 'exchange',
      refundMethod: 'card', restock: false, exchange: [{ productId: 'b8', qty: 1 }]
    });
    expect(r).toMatchObject({ ok: true, settlement: { kind: 'collect' } });
    const after = (await repos.shift.get('bdc', 'principal'))!;
    expect(after.cashSales).toBe(shift.cashSales);
    expect(after.cardSales).toBe(shift.cardSales + (r.ok ? r.settlement.amount : 0));
  });
});

describe('I5 cobranza no cuenta como venta', () => {
  it('un abono no incrementa las ventas del turno', async () => {
    const before = (await repos.shift.get('bdc', 'principal'))!;
    const r = await registerPayment({ ...base, targets: [{ kind: 'layaway', id: 'AP-0002' }], amount: 1000, method: 'cash', note: '' });
    expect(r.ok).toBe(true);
    const after = (await repos.shift.get('bdc', 'principal'))!;
    expect(after.salesTotal).toBe(before.salesTotal);
    expect(after.cashSales).toBe(before.cashSales + 1000);
  });
});

describe('I7 las operaciones sensibles también llegan a la outbox', () => {
  it('cancelar una factura, cerrar turno y mover efectivo encolan su operación', async () => {
    const { cutZ, recordMovement, saveCounts } = await import('./shiftService');
    const { cancelInvoice, invoiceIndividual } = await import('./invoiceService');
    const { useConnection } = await import('../stores/connection');
    useConnection.getState().setOnline(true);
    const before = await db.outbox.count();
    await recordMovement('bdc', 'principal', { kind: 'in', amount: 100, reason: 'Fondo', authorizedBy: 'G' });
    const inv = await invoiceIndividual({ ...base, saleId: 'T-001279', rfc: 'DPE150611K2', name: 'Distribuidora', cfdiUse: 'G03', email: 'a@b.mx' });
    expect(inv.ok).toBe(true);
    if (inv.ok) await cancelInvoice({ companyId: 'bdc', invoiceId: inv.doc.id, authorizedBy: 'Admin' });
    await saveCounts('bdc', 'principal', new Array(11).fill(0));
    await cutZ('bdc', 'principal', { authorizedBy: 'G' });
    const types = (await db.outbox.toArray()).slice(before).map((o) => o.type);
    expect(types).toEqual(expect.arrayContaining(['cash', 'shift', 'invoice']));
  });
});
