import { beforeAll, describe, expect, it } from 'vitest';
import { ventaBody } from '../api/ventaBody';
import { renderTicket } from '../domain/ticket';
import { db } from './db';
import { repos } from './repositories';
import { registerReturn, UNPAID_RETURN } from './returnService';
import { completeSale, sendSaleToCaja } from './saleService';
import { seedIfEmpty } from './seed';

beforeAll(async () => { await seedIfEmpty(); });

const base = { companyId: 'bdc', branch: 'principal' as const, cashier: 'Ana Martínez', customerId: 'public' };
const ctx = { kosu: '101', kobo: '101', caja: 'C01', modalidad: 'X01', cajero: 'Ana', kofu: 'JCR' };

describe('Enviar a caja', () => {
  it('registra la venta sin pagos: stock, turno sin efectivo y outbox', async () => {
    const shiftBefore = (await repos.shift.get('bdc', 'principal'))!;
    const stockBefore = (await repos.product.byId('bdc', 'b1'))!.stock.principal;
    const outboxBefore = await db.outbox.count();
    const r = await sendSaleToCaja({ ...base, lines: [{ productId: 'b1', qty: 2, unitPrice: 14900 }], observation: '  Juan   Pérez ' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.sale).toMatchObject({ method: 'caja', methodLabel: 'Por cobrar en caja', observation: 'Juan Pérez', payments: [], change: 0, total: 29800 });
    expect(r.change).toBe(0);
    expect((await repos.product.byId('bdc', 'b1'))!.stock.principal).toBe(stockBefore - 2);
    const shift = (await repos.shift.get('bdc', 'principal'))!;
    expect(shift.tickets).toBe(shiftBefore.tickets + 1);
    expect(shift.salesTotal).toBe(shiftBefore.salesTotal + 29800);
    expect(shift.cashSales).toBe(shiftBefore.cashSales);
    expect(shift.cardSales).toBe(shiftBefore.cardSales);
    expect(await db.outbox.count()).toBe(outboxBefore + 1);
    const row = (await db.outbox.toArray()).at(-1)!;
    expect(row).toMatchObject({ type: 'sale', payload: { saleId: r.sale.id, payments: [] } });
  });

  it('el cuerpo de /ventas/ va CONTADO, sin pagos, pago pendiente y con observacion', async () => {
    const r = await sendSaleToCaja({ ...base, lines: [{ productId: 'b1', qty: 1, unitPrice: 14900 }], observation: 'Juan Pérez' });
    if (!r.ok) throw new Error('no registró');
    const b = ventaBody((await repos.sale.byId('bdc', r.sale.id))!, ctx);
    expect(b).toMatchObject({ tipo: 'CONTADO', tipodoc: 'CONTADO', pagos: [], espgdo: 'P', vaabdo: 0, cambio: 0, observacion: 'Juan Pérez', total: 149 });
  });

  it('sin nombre del cliente no registra nada', async () => {
    const before = await db.sales.count();
    const r = await sendSaleToCaja({ ...base, lines: [{ productId: 'b1', qty: 1, unitPrice: 14900 }], observation: '   ' });
    expect(r).toEqual({ ok: false, reason: 'payment', error: 'Escribe el nombre del cliente.' });
    expect(await db.sales.count()).toBe(before);
  });

  it('con turno cerrado no registra', async () => {
    const shift = (await repos.shift.get('bdc', 'alterno'))!;
    await repos.shift.save({ ...shift, open: false });
    const r = await sendSaleToCaja({ ...base, branch: 'alterno', lines: [{ productId: 'b1', qty: 1, unitPrice: 14900 }], observation: 'Juan' });
    expect(r).toEqual({ ok: false, reason: 'shift_closed' });
    await repos.shift.save(shift);
  });

  it('no se puede devolver dinero de una venta que no se cobró', async () => {
    const r = await sendSaleToCaja({ ...base, lines: [{ productId: 'b1', qty: 1, unitPrice: 14900 }], observation: 'Juan' });
    if (!r.ok) throw new Error('no registró');
    const ret = await registerReturn({
      companyId: 'bdc', branch: 'principal', saleId: r.sale.id, requested: [{ productId: 'b1', qty: 1 }], reason: 'defectuoso',
      resolution: 'refund', refundMethod: 'cash', restock: true, authorizedBy: 'Gerente'
    });
    expect(ret).toEqual({ ok: false, reason: 'invalid', error: UNPAID_RETURN });
  });
});

describe('ticket de Enviar a caja', () => {
  const t = {
    legalName: 'Bicicletas del Centro', rfc: 'BDC010101AAA', branchName: 'Principal', register: 'Caja 1', cashier: 'Ana',
    folio: 'T-1', date: new Date('2026-12-07T12:00:00'), customerName: 'Público en general',
    lines: [{ name: 'Cámara', qty: 2, unitPrice: 14900 }], payments: [], change: 0
  };

  it('imprime PAGAR EN CAJA, el cliente de la venta, el importe por pagar y al final quien compra', () => {
    const lines = renderTicket({ ...t, kind: 'caja', observation: 'Juan Pérez' });
    const out = lines.join('\n');
    expect(out).toContain('PAGAR EN CAJA');
    expect(out).toContain('Cliente: Público en general');
    expect(lines.at(-1)).toBe('Nombre de quien compra: Juan Pérez');
    expect(out).toMatch(/Por pagar en caja\s+\$298\.00/);
    expect(out).not.toMatch(/Efectivo|Tarjeta|Cambio/);
  });

  it('los demás tickets no cambian', () => {
    const out = renderTicket({ ...t, payments: [{ method: 'cash', amount: 30000 }], change: 200 }).join('\n');
    expect(out).toContain('Cliente: Público en general');
    expect(out).not.toContain('PAGAR EN CAJA');
  });
});

describe('vender sin existencia', () => {
  it('con existencia 0 vende si se permite y la existencia local queda en 0; si no, se rechaza', async () => {
    const p = (await repos.product.byId('bdc', 'b1'))!;
    await repos.product.adjustStock('bdc', 'principal', 'b1', -p.stock.principal);
    expect((await repos.product.byId('bdc', 'b1'))!.stock.principal).toBe(0);
    const lines = [{ productId: 'b1', qty: 2, unitPrice: 14900 }];
    expect(await sendSaleToCaja({ ...base, lines, observation: 'Juan' })).toMatchObject({ ok: false, reason: 'stock', available: 0 });
    expect((await sendSaleToCaja({ ...base, lines, observation: 'Juan', allowNoStock: true })).ok).toBe(true);
    expect((await completeSale({ ...base, lines, allowNoStock: true, payments: [{ method: 'cash', amount: 29800 }] })).ok).toBe(true);
    expect((await repos.product.byId('bdc', 'b1'))!.stock.principal).toBe(0);
  });
});
