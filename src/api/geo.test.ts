import type { AxiosAdapter } from 'axios';
import { describe, expect, it } from 'vitest';
import { createApiClient } from './client';
import { createPosnbr } from './posnbr';

function api(handler: (url: string) => unknown, urls: string[] = []) {
  const adapter: AxiosAdapter = async (config) => { urls.push(config.url ?? ''); return { data: handler(config.url ?? ''), status: 200, statusText: '', headers: {}, config }; };
  return createPosnbr(createApiClient({ baseURL: 'http://x/api/posnbr', adapter }));
}

describe('estados y municipios', () => {
  it('estados: limpia los nombres con relleno y ordena alfabéticamente', async () => {
    const a = api(() => ({ success: true, estados: [{ KOCI: '010', NOKOCI: 'Durango      ' }, { KOCI: '001', NOKOCI: 'Aguascalientes   ' }] }));
    expect(await a.estados()).toEqual([{ code: '001', name: 'Aguascalientes' }, { code: '010', name: 'Durango' }]);
  });

  it('municipios: el KOCI viaja con 3 dígitos y el código es el KOCM', async () => {
    const urls: string[] = [];
    const a = api(() => ({ success: true, municipio: [{ KOCI: '010', KOCM: '005', NOKOCM: 'Durango     ' }, { KOCI: '010', KOCM: '001', NOKOCM: 'Canatlan   ' }] }), urls);
    expect(await a.municipios('10')).toEqual([{ code: '001', name: 'Canatlan' }, { code: '005', name: 'Durango' }]);
    expect(urls[0]).toBe('/municipios/010');
  });

  it('respuesta vacía → lista vacía', async () => {
    expect(await api(() => ({ success: true, municipio: [] })).municipios('010')).toEqual([]);
  });
});
