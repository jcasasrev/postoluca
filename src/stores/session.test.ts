import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { seedIfEmpty } from '../data/seed';
import { repos } from '../data/repositories';
import { useCompany } from './company';
vi.mock('../api', () => ({ API_MODE: 'mock', posnbr: {}, catalogSource: () => ({}), setToken: () => {} }));

import { MANAGER_PIN, useSession } from './session';

beforeAll(async () => {
  await seedIfEmpty();
});

beforeEach(async () => {
  useSession.getState().logout();
  const shift = await repos.shift.get('bdc', 'principal');
  await repos.shift.save({ ...shift!, open: true });
  useCompany.setState({ companyId: 'bdc' });
});

describe('session', () => {
  it('login con credenciales incorrectas falla con mensaje', async () => {
    const r = await useSession.getState().login('admin', 'x');
    expect(r.ok).toBe(false);
    expect(r.ok ? '' : r.error).toMatch(/incorrect/i);
    expect(useSession.getState().user).toBeNull();
  });

  it('login con cuenta demo carga el usuario con su rol y sucursal', async () => {
    expect((await useSession.getState().login('cajero01', '1234')).ok).toBe(true);
    const u = useSession.getState().user!;
    expect(u.role).toBe('cashier');
    expect(u.branch).toBe('alterno');
  });

  it('login ignora mayúsculas y espacios del usuario', async () => {
    expect((await useSession.getState().login('  Admin ', 'admin123')).ok).toBe(true);
  });

  it('authorize valida el PIN de gerente', () => {
    expect(useSession.getState().authorize(MANAGER_PIN)).toBe(true);
    expect(useSession.getState().authorize('9999')).toBe(false);
  });
});

describe('company', () => {
  it('switchCompany con turno abierto se bloquea', async () => {
    await useSession.getState().login('admin', 'admin123');
    const r = await useCompany.getState().switchCompany('rlr');
    expect(r).toEqual({ ok: false, reason: 'shift_open' });
    expect(useCompany.getState().companyId).toBe('bdc');
  });

  it('switchCompany con turno cerrado cambia de empresa', async () => {
    await useSession.getState().login('admin', 'admin123');
    const shift = await repos.shift.get('bdc', 'principal');
    await repos.shift.save({ ...shift!, open: false });
    const r = await useCompany.getState().switchCompany('rlr');
    expect(r).toEqual({ ok: true });
    expect(useCompany.getState().companyId).toBe('rlr');
  });
});
