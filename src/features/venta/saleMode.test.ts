import { afterEach, describe, expect, it, vi } from 'vitest';

const load = async () => { vi.resetModules(); return import('./saleMode'); };

describe('VITE_VENDER_SIN_EXISTENCIA', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('true habilita vender sin existencia', async () => {
    vi.stubEnv('VITE_VENDER_SIN_EXISTENCIA', 'true');
    expect((await load()).VENDER_SIN_EXISTENCIA).toBe(true);
  });

  it('false o vacía lo deja en manos del permiso', async () => {
    vi.stubEnv('VITE_VENDER_SIN_EXISTENCIA', 'false');
    expect((await load()).VENDER_SIN_EXISTENCIA).toBe(false);
    vi.stubEnv('VITE_VENDER_SIN_EXISTENCIA', '');
    expect((await load()).VENDER_SIN_EXISTENCIA).toBe(false);
  });
});
