import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// Las pruebas no deben hablar con el backend real (el .env local usa modo api): el carrito consulta `API_MODE` con import diferido.
vi.mock('../api', () => ({ API_MODE: 'mock', posnbr: {}, catalogSource: () => ({ companyId: 'bdc', kosu: '101', kobo: '101' }) }));
import { repos } from '../data/repositories';
import { seedIfEmpty } from '../data/seed';
import type { ProductRecord } from '../data/types';
import { useCart } from './cart';

let cam: ProductRecord;
let frenos: ProductRecord;

beforeAll(async () => {
  await seedIfEmpty();
  cam = (await repos.product.byId('bdc', 'b1'))!;
  frenos = (await repos.product.byId('bdc', 'b8'))!;
});

beforeEach(async () => {
  useCart.getState().clear();
  for (const p of await repos.pendingSale.list('bdc')) await repos.pendingSale.remove('bdc', p.id);
});

const ctx = { companyId: 'bdc', branch: 'principal' as const, allowNoStock: false };

describe('cart store', () => {
  it('el cliente por defecto es Público en general', () => {
    expect(useCart.getState().customerId).toBe('public');
  });

  it('agregar suma líneas y respeta el stock disponible', () => {
    for (let i = 0; i < 3; i++) expect(useCart.getState().add(frenos, ctx).ok).toBe(true);
    const r = useCart.getState().add(frenos, ctx);
    expect(r).toEqual({ ok: false, reason: 'stock', available: 3 });
    expect(useCart.getState().lines[0].qty).toBe(3);
  });

  it('con permiso de venta sin existencia se puede exceder el stock', () => {
    for (let i = 0; i < 4; i++) useCart.getState().add(frenos, { ...ctx, allowNoStock: true });
    expect(useCart.getState().lines[0].qty).toBe(4);
  });

  it('los servicios no validan stock', async () => {
    const svc = (await repos.product.byId('bdc', 'b3'))!;
    expect(useCart.getState().add(svc, ctx).ok).toBe(true);
  });

  it('no mezcla empresas en el carrito', async () => {
    useCart.getState().add(cam, ctx);
    const other = (await repos.product.byId('rlr', 'r1'))!;
    expect(useCart.getState().add(other, { ...ctx, companyId: 'rlr' })).toEqual({ ok: false, reason: 'company' });
  });

  it('park guarda el carrito como venta pendiente y lo limpia; resume lo restaura', async () => {
    useCart.getState().add(cam, ctx);
    useCart.getState().add(cam, ctx);
    const id = await useCart.getState().park(ctx.companyId, ctx.branch);
    expect(useCart.getState().lines).toEqual([]);
    expect((await repos.pendingSale.listByBranch('bdc', 'principal')).map((p) => p.id)).toContain(id);
    await useCart.getState().resume('bdc', id!);
    expect(useCart.getState().lines).toEqual([{ productId: 'b1', qty: 2, unitPrice: 14900 }]);
    expect(await repos.pendingSale.byId('bdc', id!)).toBeUndefined();
  });

  it('park con carrito vacío no crea pendiente', async () => {
    expect(await useCart.getState().park('bdc', 'principal')).toBeNull();
  });
});
