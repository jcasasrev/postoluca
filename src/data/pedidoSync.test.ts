import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/errors';
import { pedidoBody } from '../api/pedidoBody';
import { db } from './db';
import { drain, setPedidoSender } from './outbox';
import { createPedidoSender } from './pedidoSender';
import { repos } from './repositories';
import { seedIfEmpty } from './seed';
import { requestTransfer } from './transferService';
import { useConnection } from '../stores/connection';

vi.mock('../api', () => ({ catalogSource: () => ({ companyId: 'bdc', kosu: '101', kobo: '101' }), API_MODE: 'api' }));

const ctx = { kosu: '101', kobo: '101', caja: 'C01', modalidad: 'X01' };
const crearPedido = vi.fn();

beforeAll(async () => { await seedIfEmpty(); });
beforeEach(async () => {
  await db.outbox.clear();
  crearPedido.mockReset();
  useConnection.getState().setOnline(true);
});
afterEach(() => setPedidoSender(null));

async function pedir() {
  setPedidoSender(null); // sin envío automático: cada prueba llama a drain a mano
  const r = await requestTransfer({ companyId: 'bdc', requester: 'principal', supplier: 'alterno', lines: [{ productId: 'b1', requested: 3 }, { productId: 'b2', requested: 1 }], note: 'Urgente', requestedBy: 'Ana', requesterCode: 'JCR', checkStock: false });
  if (!r.ok) throw new Error(r.reason);
  setPedidoSender(createPedidoSender({ crearPedido, context: () => ctx }));
  return r.transfer;
}

describe('cuerpo de POST /pedidos/', () => {
  it('lleva folio de 10 dígitos, bodegas origen/destino, kofu y partidas con nulido/tipr y sin precios', async () => {
    const t = await pedir();
    expect(t.folio).toMatch(/^\d{10}$/);
    const b = pedidoBody({
      folio: t.folio!, createdAt: t.createdAt, note: t.note ?? '', origin: { sucursal: '101', bodega: '102' }, destination: { sucursal: '101', bodega: '101' },
      lines: t.lines.map((l) => ({ productId: l.productId, name: l.productId, qty: l.requested }))
    }, { ...ctx, cajero: 'Ana', kofu: 'JCR' });
    expect(b).toMatchObject({ tipo: 'PEDIDO', tipodoc: 'PEDIDO', kofu: 'JCR', nota: 'Urgente', bodegaorigen: { bodega: '102' }, bodegadestino: { bodega: '101' } });
    expect(b.partidas).toMatchObject([{ nulido: '00001', tipr: 'FPN', codigo: 'b1', cantidad: 3 }, { nulido: '00002', codigo: 'b2', cantidad: 1 }]);
    expect(JSON.stringify(b)).not.toContain('precio');
  });

  it('los folios de pedido son consecutivos', async () => {
    const a = await pedir(); const b = await pedir();
    expect(Number(b.folio)).toBe(Number(a.folio) + 1);
  });
});

describe('envío de pedidos desde la outbox', () => {
  it('éxito: queda enviado con la Idempotency-Key estable y el solicitante', async () => {
    const t = await pedir();
    crearPedido.mockResolvedValue({ duplicate: false, serverFolio: 'PED-SRV' });
    const r = await drain();
    expect(r.ok).toHaveLength(1);
    expect(crearPedido).toHaveBeenCalledWith(expect.objectContaining({ folio: t.folio, cajero: 'Ana', kofu: 'JCR' }), `order:bdc:${t.folio}`);
    expect(await db.outbox.toArray()).toMatchObject([{ status: 'done', serverRef: 'PED-SRV' }]);
  });

  it('sin red: sigue pendiente', async () => {
    await pedir();
    crearPedido.mockRejectedValue(new ApiError('network', 'Sin conexión con el servidor.'));
    const r = await drain();
    expect(r.stalled).toBe('network');
    expect((await db.outbox.toArray())[0]).toMatchObject({ status: 'pending' });
  });

  it('la surtidora es una bodega del sistema (KOSU/KOBO) y la solicitante la de la sesión', async () => {
    setPedidoSender(null);
    const r = await requestTransfer({ companyId: 'bdc', requester: 'principal', supplier: '105/105', supplierName: 'BODEGA TIENDA 05', lines: [{ productId: 'b1', requested: 2 }], note: '', requestedBy: 'Ana', requesterCode: 'JCR', checkStock: false });
    if (!r.ok) throw new Error(r.reason);
    setPedidoSender(createPedidoSender({ crearPedido, context: () => ctx }));
    crearPedido.mockResolvedValue({ duplicate: false });
    await drain();
    expect(crearPedido).toHaveBeenCalledWith(expect.objectContaining({ bodegaorigen: { sucursal: '105', bodega: '105' }, bodegadestino: { sucursal: '101', bodega: '101' } }), expect.any(String));
    expect((await repos.transfer.byId('bdc', r.transfer.id))?.supplierName).toBe('BODEGA TIENDA 05');
  });

  it('surtir y recibir no se envían a /pedidos/', async () => {
    const t = await pedir();
    await db.outbox.add({ id: 'x1', idempotencyKey: 'k-fulfill', type: 'transfer', companyId: 'bdc', payload: { action: 'fulfill', id: t.id }, status: 'pending', createdAt: new Date().toISOString() });
    crearPedido.mockResolvedValue({ duplicate: false });
    await drain();
    expect(crearPedido).toHaveBeenCalledTimes(1);
  });
});

