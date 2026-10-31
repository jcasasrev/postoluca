import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { issueCfdi, createOp, receiveOp } from './intercompanyService';
import { repos } from './repositories';
import { seedIfEmpty } from './seed';
import { useConnection } from '../stores/connection';

beforeAll(async () => {
  await seedIfEmpty();
});
beforeEach(() => useConnection.getState().setOnline(true));

const stock = async (company: string, id: string) => (await repos.product.byId(company, id))!.stock.principal;

describe('createOp', () => {
  it('crea la operación autorizada con precios del vendedor y sin tocar inventario ni caja', async () => {
    const shiftBefore = await repos.shift.get('bdc', 'principal');
    const before = await stock('bdc', 'b2');
    const r = await createOp({ sellerId: 'bdc', buyerId: 'rlr', lines: [{ productId: 'b2', qty: 2 }], authorizedBy: 'Ana Martínez', payment: 'Crédito 30 días' });
    expect(r.ok && r.op).toMatchObject({ id: 'IC-0009', status: 'autorizada', sellerId: 'bdc', buyerId: 'rlr' });
    expect(r.ok && r.op.lines[0]).toMatchObject({ unitPrice: 68900, qty: 2, shipped: 0, received: 0 });
    expect(await stock('bdc', 'b2')).toBe(before);
    expect(await repos.shift.get('bdc', 'principal')).toEqual(shiftBefore);
  });

  it('rechaza operaciones inválidas', async () => {
    const base = { sellerId: 'bdc', buyerId: 'rlr', authorizedBy: 'Admin', payment: 'Contado' };
    expect(await createOp({ ...base, lines: [] })).toMatchObject({ ok: false, reason: 'empty' });
    expect(await createOp({ ...base, buyerId: 'bdc', lines: [{ productId: 'b2', qty: 1 }] })).toMatchObject({ ok: false, reason: 'same_company' });
    expect(await createOp({ ...base, lines: [{ productId: 'b10', qty: 1 }] })).toMatchObject({ ok: false, reason: 'unmapped', productId: 'b10' });
    expect(await createOp({ ...base, authorizedBy: '', lines: [{ productId: 'b2', qty: 1 }] })).toMatchObject({ ok: false, reason: 'authorization_required' });
  });
});

describe('issueCfdi', () => {
  it('sin conexión no timbra', async () => {
    useConnection.getState().setOnline(false);
    expect(await issueCfdi('IC-0009')).toMatchObject({ ok: false, reason: 'offline' });
  });

  it('timbra con Carta Porte, surte y deja la mercancía en tránsito', async () => {
    const before = await stock('bdc', 'b2');
    const r = await issueCfdi('IC-0009');
    expect(r.ok && r.op.status).toBe('en_transito');
    expect(r.ok && r.op.cfdi).toMatchObject({ cartaPorte: true });
    expect(r.ok && r.op.cfdi?.uuid).toMatch(/^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
    expect(await stock('bdc', 'b2')).toBe(before - 2);
    expect(await issueCfdi('IC-0009')).toMatchObject({ ok: false, reason: 'invalid_state' });
  });

  it('no timbra si el vendedor no tiene existencias', async () => {
    const op = await createOp({ sellerId: 'bdc', buyerId: 'rlr', lines: [{ productId: 'b8', qty: 99 }], authorizedBy: 'Admin', payment: 'Contado' });
    expect(await issueCfdi(op.ok ? op.op.id : '')).toMatchObject({ ok: false, reason: 'stock' });
  });
});

describe('receiveOp', () => {
  it('sin conexión no recibe', async () => {
    useConnection.getState().setOnline(false);
    expect(await receiveOp('IC-0009', { b2: 1 }, 'Carlos')).toMatchObject({ ok: false, reason: 'offline' });
  });

  it('recepción parcial sube el inventario del comprador con el producto mapeado', async () => {
    const before = await stock('rlr', 'r1');
    const r = await receiveOp('IC-0009', { b2: 1 }, 'Carlos');
    expect(r.ok && r.op.status).toBe('en_transito');
    expect(await stock('rlr', 'r1')).toBe(before + 1);
  });

  it('no permite recibir más de lo pendiente y al completar queda recibida', async () => {
    expect(await receiveOp('IC-0009', { b2: 5 }, 'Carlos')).toMatchObject({ ok: false, reason: 'invalid' });
    const r = await receiveOp('IC-0009', { b2: 1 }, 'Carlos');
    expect(r.ok && r.op.status).toBe('recibida');
  });

  it('una operación sin timbrar no se puede recibir', async () => {
    const op = await createOp({ sellerId: 'bdc', buyerId: 'rlr', lines: [{ productId: 'b4', qty: 1 }], authorizedBy: 'Admin', payment: 'Contado' });
    expect(await receiveOp(op.ok ? op.op.id : '', { b4: 1 }, 'x')).toMatchObject({ ok: false, reason: 'invalid_state' });
  });
});
