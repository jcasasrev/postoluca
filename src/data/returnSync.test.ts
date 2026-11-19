import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/errors';
import { devolucionBody } from '../api/devolucionBody';
import { ventaBody } from '../api/ventaBody';
import { db } from './db';
import { drain, setReturnSender } from './outbox';
import { registerReturn } from './returnService';
import { createReturnSender } from './returnSender';
import { repos } from './repositories';
import { seedIfEmpty } from './seed';
import { useConnection } from '../stores/connection';

const base = { companyId: 'bdc', branch: 'principal' as const, reason: 'defectuoso', authorizedBy: 'G. Salas', cashier: 'Ana Martínez', cashierCode: 'JCR' };
const ctx = { kosu: '101', kobo: '101', caja: 'C01', modalidad: 'X01' };
const crearDevolucion = vi.fn();

beforeAll(async () => { await seedIfEmpty(); });
beforeEach(async () => {
  await db.outbox.clear();
  crearDevolucion.mockReset();
  useConnection.getState().setOnline(true);
});
afterEach(() => setReturnSender(null));

async function giveBack(extra: Partial<Parameters<typeof registerReturn>[0]> = {}) {
  setReturnSender(null); // sin envío automático: cada prueba llama a drain a mano
  const r = await registerReturn({ ...base, saleId: 'T-001281', requested: [{ productId: 'b1', qty: 1 }], resolution: 'refund', refundMethod: 'cash', restock: true, ...extra });
  if (!r.ok) throw new Error(r.reason);
  setReturnSender(createReturnSender({ crearDevolucion, context: () => ctx }));
  return r.doc;
}

describe('cuerpo de POST /devoluciones/', () => {
  it('lleva folio, venta origen, motivo, autorizó, cliente, partidas con nulido/tipr y la liquidación en pesos', async () => {
    const doc = await giveBack();
    const b = devolucionBody((await repos.return.byId('bdc', doc.id))!, { ...ctx, cajero: 'Ana', kofu: 'JCR' });
    expect(b).toMatchObject({
      folio: doc.id, sucursal: '101', cajero: 'Ana', kofu: 'JCR', tipo: 'DEVOLUCION', tipodoc: 'DEVOLUCION', documentoorigen: 'T-001281',
      motivo: 'defectuoso', autorizo: 'G. Salas', resolucion: 'REEMBOLSO', reingreso: true, total: 149,
      liquidacion: { tipo: 'REEMBOLSO', monto: 149, forma: 'EFECTIVO', aplicadocredito: 0 }, cambio: []
    });
    expect(b.partidas).toMatchObject([{ nulido: '00001', tipr: 'FPN', codigo: 'b1', cantidad: 1, precio: 149, importe: 149 }]);
    expect(b.cliente.codigo).toBeTruthy();
  });

  it('un cambio es de 2 documentos: la devolución (sin cambio, con ventacambio) y la venta del artículo nuevo pagada con NCV + diferencia', async () => {
    const doc = await giveBack({ resolution: 'exchange', exchange: [{ productId: 'b2', qty: 1 }] });
    const saved = (await repos.return.byId('bdc', doc.id))!;
    const b = devolucionBody(saved, { ...ctx, cajero: 'Ana', kofu: 'JCR' });
    expect(b.resolucion).toBe('CAMBIO');
    expect(b.cambio).toEqual([]);
    expect(b.ventacambio).toBe(saved.exchangeSaleId);
    expect(b.liquidacion.tipo).toBe('COBRO');
    const sale = (await repos.sale.byId('bdc', saved.exchangeSaleId!))!;
    const v = ventaBody(sale, { ...ctx, cajero: 'Ana', kofu: 'JCR' });
    expect(v.partidas).toMatchObject([{ nulido: '00001', codigo: 'b2', cantidad: 1 }]);
    const diff = b.liquidacion.monto;
    expect(v.pagos).toMatchObject([{ tidp: 'NCV', forma: 'NCV', monto: 149, documento: doc.id }, { tidp: 'EFE', forma: 'EFECTIVO', monto: diff }]);
    expect(v.pagos.reduce((t, p) => t + p.importe, 0)).toBeCloseTo(v.total, 2); // la venta queda saldada
  });

  it('un cambio por algo más barato salda la venta con NCV y reembolsa la diferencia', async () => {
    const cheap = (await repos.product.list('bdc')).find((p) => !p.service && p.price < 189000 && p.stock.principal > 0)!;
    const doc = await giveBack({ saleId: 'T-001279', requested: [{ productId: 'b4', qty: 1 }], resolution: 'exchange', exchange: [{ productId: cheap.id, qty: 1 }] });
    const saved = (await repos.return.byId('bdc', doc.id))!;
    const sale = (await repos.sale.byId('bdc', saved.exchangeSaleId!))!;
    expect(sale.payments).toEqual([{ method: 'voucher', amount: cheap.price, voucherId: doc.id }]);
    expect(saved.settlement).toEqual({ kind: 'refund', amount: 189000 - cheap.price });
  });

  it('en la outbox la devolución sale antes que la venta del cambio', async () => {
    const doc = await giveBack({ saleId: 'T-001279', requested: [{ productId: 'b4', qty: 1 }], resolution: 'exchange', exchange: [{ productId: 'b2', qty: 1 }] });
    const rows = (await db.outbox.toArray()).sort((x, y) => x.createdAt.localeCompare(y.createdAt));
    expect(rows.map((r) => r.type)).toEqual(['return', 'sale']);
    expect(rows[1].idempotencyKey).toBe(`sale:bdc:${(await repos.return.byId('bdc', doc.id))!.exchangeSaleId}`);
  });
});

describe('envío de devoluciones desde la outbox', () => {
  it('éxito: queda enviada con la Idempotency-Key estable y el cajero que la registró', async () => {
    const doc = await giveBack({ saleId: 'T-001279', requested: [{ productId: 'b4', qty: 1 }] });
    crearDevolucion.mockResolvedValue({ duplicate: false, serverFolio: 'DV-SRV' });
    const r = await drain();
    expect(r.ok).toHaveLength(1);
    expect(crearDevolucion).toHaveBeenCalledWith(expect.objectContaining({ folio: doc.id, cajero: 'Ana Martínez', kofu: 'JCR' }), `return:bdc:${doc.id}`);
    expect(await db.outbox.toArray()).toMatchObject([{ status: 'done', serverRef: 'DV-SRV' }]);
  });

  it('sin red: sigue pendiente y se reintenta con el mismo cuerpo', async () => {
    await giveBack({ saleId: 'T-001279', requested: [{ productId: 'b4', qty: 1 }] });
    crearDevolucion.mockRejectedValue(new ApiError('network', 'Sin conexión con el servidor.'));
    const r = await drain();
    expect(r.stalled).toBe('network');
    expect((await db.outbox.toArray())[0]).toMatchObject({ status: 'pending' });
  });
});
