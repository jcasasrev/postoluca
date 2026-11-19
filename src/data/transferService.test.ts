import { beforeAll, describe, expect, it } from 'vitest';
import { db } from './db';
import { repos } from './repositories';
import { seedIfEmpty } from './seed';
import { adjustInventory, fulfillTransfer, receiveTransfer, requestTransfer } from './transferService';
import { transferStatus } from '../domain/transfers';

beforeAll(async () => {
  await seedIfEmpty();
});

const stockOf = async (id: string) => (await repos.product.byId('bdc', id))!.stock;

describe('requestTransfer', () => {
  it('crea el pedido como solicitud sin mover inventario', async () => {
    const before = await stockOf('b2');
    const r = await requestTransfer({
      companyId: 'bdc', requester: 'principal', supplier: 'alterno', lines: [{ productId: 'b2', requested: 3 }],
      note: 'Reposición', requestedBy: 'Ana Martínez'
    });
    expect(r.ok && r.transfer.id).toBe('PED-0044');
    expect(r.ok && transferStatus(r.transfer)).toBe('solicitud');
    expect(await stockOf('b2')).toEqual(before);
  });

  it('rechaza pedidos sin partidas o a la misma bodega', async () => {
    expect(await requestTransfer({ companyId: 'bdc', requester: 'principal', supplier: 'alterno', lines: [], note: '', requestedBy: 'x' }))
      .toMatchObject({ ok: false, reason: 'empty' });
    expect(await requestTransfer({ companyId: 'bdc', requester: 'principal', supplier: 'principal', lines: [{ productId: 'b2', requested: 1 }], note: '', requestedBy: 'x' }))
      .toMatchObject({ ok: false, reason: 'same_warehouse' });
  });
});

describe('fulfillTransfer', () => {
  it('no permite surtir más de lo solicitado', async () => {
    const r = await fulfillTransfer({ companyId: 'bdc', id: 'PED-0043', shipped: { b4: 9 }, shippedBy: 'Carlos Méndez', note: '' });
    expect(r).toMatchObject({ ok: false, reason: 'invalid' });
  });

  it('no permite surtir más de lo que tiene la bodega surtidora', async () => {
    const req = await requestTransfer({ companyId: 'bdc', requester: 'principal', supplier: 'alterno', lines: [{ productId: 'b9', requested: 5 }], note: '', requestedBy: 'x', checkStock: false });
    expect(req.ok).toBe(true);
    const r = await fulfillTransfer({ companyId: 'bdc', id: req.ok ? req.transfer.id : '', shipped: { b9: 5 }, shippedBy: 'x', note: '' });
    expect(r).toMatchObject({ ok: false, reason: 'stock', productId: 'b9' });
  });

  it('surte: genera guía, descuenta de la surtidora y pasa a tránsito', async () => {
    const before = await stockOf('b4');
    const r = await fulfillTransfer({ companyId: 'bdc', id: 'PED-0043', shipped: { b4: 4, b10: 6 }, shippedBy: 'Carlos Méndez', note: 'Completo' });
    expect(r.ok && r.transfer.transferGuide?.id).toBe('GT-0043');
    const after = await stockOf('b4');
    expect(after.alterno).toBe(before.alterno - 4);
    expect(after.transit).toBe(before.transit + 4);
    expect(after.principal).toBe(before.principal);
    expect(r.ok && transferStatus(r.transfer)).toBe('en_transito');
  });

  it('no se puede surtir dos veces el mismo pedido', async () => {
    expect(await fulfillTransfer({ companyId: 'bdc', id: 'PED-0043', shipped: { b4: 1 }, shippedBy: 'x', note: '' }))
      .toMatchObject({ ok: false, reason: 'already_shipped' });
  });
});

describe('receiveTransfer', () => {
  it('recepción parcial: sube el inventario destino y deja pendiente en la misma guía', async () => {
    const before = await stockOf('b4');
    const r = await receiveTransfer({ companyId: 'bdc', id: 'PED-0043', received: { b4: 2 }, receivedBy: 'Ana Martínez', note: 'Faltan 2' });
    expect(r.ok && r.guide.id).toBe('GR-0043-01');
    const after = await stockOf('b4');
    expect(after.principal).toBe(before.principal + 2);
    expect(after.transit).toBe(before.transit - 2);
    const t = (await repos.transfer.byId('bdc', 'PED-0043'))!;
    expect(transferStatus(t)).toBe('recepcion_parcial');
  });

  it('no se puede recibir más de lo pendiente', async () => {
    expect(await receiveTransfer({ companyId: 'bdc', id: 'PED-0043', received: { b4: 3 }, receivedBy: 'x', note: '' }))
      .toMatchObject({ ok: false, reason: 'invalid' });
  });

  it('al recibir todo queda recibida con una segunda guía', async () => {
    const r = await receiveTransfer({ companyId: 'bdc', id: 'PED-0043', received: { b4: 2, b10: 6 }, receivedBy: 'Ana Martínez', note: '' });
    expect(r.ok && r.guide.id).toBe('GR-0043-02');
    expect(transferStatus((await repos.transfer.byId('bdc', 'PED-0043'))!)).toBe('recibida');
  });

  it('no se recibe un pedido que aún no se surte', async () => {
    const req = await requestTransfer({ companyId: 'bdc', requester: 'principal', supplier: 'alterno', lines: [{ productId: 'b1', requested: 1 }], note: '', requestedBy: 'x' });
    expect(await receiveTransfer({ companyId: 'bdc', id: req.ok ? req.transfer.id : '', received: { b1: 1 }, receivedBy: 'x', note: '' }))
      .toMatchObject({ ok: false, reason: 'not_shipped' });
  });
});

describe('adjustInventory', () => {
  const base = { companyId: 'bdc', warehouse: 'principal' as const, productId: 'b5', user: 'Ana Martínez' };

  it('exige motivo y autorización', async () => {
    expect(await adjustInventory({ ...base, delta: -1, reason: '', authorizedBy: 'G' })).toMatchObject({ ok: false, reason: 'reason_required' });
    expect(await adjustInventory({ ...base, delta: -1, reason: 'Merma', authorizedBy: '' })).toMatchObject({ ok: false, reason: 'authorization_required' });
  });

  it('bloquea el stock negativo', async () => {
    expect(await adjustInventory({ ...base, delta: -999, reason: 'Merma', authorizedBy: 'G' })).toMatchObject({ ok: false, reason: 'negative' });
  });

  it('aplica el ajuste y deja rastro de auditoría con valores antes y después', async () => {
    const before = (await stockOf('b5')).principal;
    const r = await adjustInventory({ ...base, delta: -2, reason: 'Merma', authorizedBy: 'G. Salas' });
    expect(r.ok).toBe(true);
    expect((await stockOf('b5')).principal).toBe(before - 2);
    const audit = await db.audit.toArray();
    expect(audit.at(-1)).toMatchObject({ action: 'inventory_adjust', before: before, after: before - 2, reason: 'Merma', authorizedBy: 'G. Salas' });
  });
});

describe('requestTransfer: stock de la surtidora y auditoría', () => {
  it('rechaza pedir más de lo disponible en la surtidora, sumando partidas repetidas', async () => {
    const avail = (await stockOf('b2')).alterno;
    const r = await requestTransfer({
      companyId: 'bdc', requester: 'principal', supplier: 'alterno', note: '', requestedBy: 'x',
      lines: [{ productId: 'b2', requested: avail }, { productId: 'b2', requested: 1 }]
    });
    expect(r).toMatchObject({ ok: false, reason: 'stock', productId: 'b2', available: avail });
  });
  it('permite omitir la validación cuando no hay existencias de otras bodegas (modo api)', async () => {
    const r = await requestTransfer({
      companyId: 'bdc', requester: 'principal', supplier: 'alterno', note: '', requestedBy: 'x', checkStock: false,
      lines: [{ productId: 'b2', requested: 99999 }]
    });
    expect(r.ok).toBe(true);
  });
  it('audita la solicitud', async () => {
    const r = await requestTransfer({ companyId: 'bdc', requester: 'principal', supplier: 'alterno', note: 'Urgente', requestedBy: 'Ana', lines: [{ productId: 'b2', requested: 1 }] });
    expect(r.ok).toBe(true);
    expect((await db.audit.toArray()).at(-1)).toMatchObject({ action: 'transfer_request', user: 'Ana', reason: 'Urgente' });
  });
});
