import { beforeAll, describe, expect, it, vi } from 'vitest';
import { repos } from '../data/repositories';
import { seedIfEmpty } from '../data/seed';
import { useCart } from './cart';
import { useCompany } from './company';
vi.mock('../api', () => ({ API_MODE: 'mock', posnbr: {}, catalogSource: () => ({}), setToken: () => {} }));

import { useSession } from './session';

beforeAll(async () => {
  await seedIfEmpty();
});

describe('C4 aislamiento del carrito', () => {
  it('cambiar de empresa descarta el ticket en curso', async () => {
    await useSession.getState().login('admin', 'admin123');
    useCart.setState({ lines: [{ productId: 'b1', qty: 1, unitPrice: 14900 }], companyId: 'bdc' });
    const shift = await repos.shift.get('bdc', 'principal');
    await repos.shift.save({ ...shift!, open: false });
    const r = await useCompany.getState().switchCompany('rlr');
    expect(r.ok).toBe(true);
    expect(useCart.getState().lines).toEqual([]);
  });

  it('cerrar sesión descarta el ticket en curso', () => {
    useCart.setState({ lines: [{ productId: 'r1', qty: 1, unitPrice: 100 }], companyId: 'rlr' });
    useSession.getState().logout();
    expect(useCart.getState().lines).toEqual([]);
  });
});
