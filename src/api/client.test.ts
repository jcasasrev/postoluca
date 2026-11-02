import { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';
import { describe, expect, it } from 'vitest';
import { ApiError } from './errors';
import { createApiClient } from './client';
import { withRetry } from './retry';

function reply(status: number, data: unknown = {}): AxiosAdapter {
  return async (config: InternalAxiosRequestConfig) => {
    const response = { data, status, statusText: '', headers: {}, config };
    if (status >= 400) throw new AxiosError('fail', String(status), config, null, response);
    return response;
  };
}
const networkDown: AxiosAdapter = async (config) => { throw new AxiosError('Network Error', 'ERR_NETWORK', config); };

describe('createApiClient', () => {
  it('envía Authorization y X-Company-Id cuando hay sesión', async () => {
    let seen: Record<string, unknown> = {};
    const adapter: AxiosAdapter = async (config) => {
      seen = { auth: config.headers.get('Authorization'), company: config.headers.get('X-Company-Id') };
      return { data: {}, status: 200, statusText: '', headers: {}, config };
    };
    const api = createApiClient({ baseURL: 'http://x', adapter, getToken: () => 'tok', getCompanyId: () => 'bdc' });
    await api.get('/ping');
    expect(seen).toEqual({ auth: 'Bearer tok', company: 'bdc' });
  });

  it('no envía Authorization sin token', async () => {
    let auth: unknown = 'unset';
    const adapter: AxiosAdapter = async (config) => {
      auth = config.headers.get('Authorization');
      return { data: {}, status: 200, statusText: '', headers: {}, config };
    };
    await createApiClient({ baseURL: 'http://x', adapter, getToken: () => null }).get('/ping');
    expect(auth).toBeFalsy();
  });

  it('normaliza la caída de red como ApiError network', async () => {
    const api = createApiClient({ baseURL: 'http://x', adapter: networkDown });
    await expect(api.get('/ping')).rejects.toMatchObject({ kind: 'network' });
    await expect(api.get('/ping')).rejects.toBeInstanceOf(ApiError);
  });

  it('normaliza 401 como unauthorized y 500 como server', async () => {
    await expect(createApiClient({ baseURL: 'http://x', adapter: reply(401) }).get('/a')).rejects.toMatchObject({ kind: 'unauthorized', status: 401 });
    await expect(createApiClient({ baseURL: 'http://x', adapter: reply(503) }).get('/a')).rejects.toMatchObject({ kind: 'server', status: 503 });
  });

  it('normaliza el rechazo del sistema actual (409 con code) como rejected', async () => {
    const api = createApiClient({ baseURL: 'http://x', adapter: reply(409, { code: 'STOCK', message: 'sin existencia' }) });
    await expect(api.post('/pos/ventas', {})).rejects.toMatchObject({ kind: 'rejected', status: 409, rejection: { code: 'STOCK' } });
  });

  it('un 4xx sin code reconocido es client, no rejected', async () => {
    const api = createApiClient({ baseURL: 'http://x', adapter: reply(400, { message: 'mal' }) });
    await expect(api.post('/pos/ventas', {})).rejects.toMatchObject({ kind: 'client', status: 400 });
  });

  it('llama onUnauthorized con un 401', async () => {
    let called = 0;
    const api = createApiClient({ baseURL: 'http://x', adapter: reply(401), onUnauthorized: () => { called++; } });
    await api.get('/a').catch(() => undefined);
    expect(called).toBe(1);
  });
});

describe('withRetry', () => {
  const noSleep = async () => undefined;
  const err = (kind: 'network' | 'server' | 'client' | 'rejected') => new ApiError(kind, 'x');

  it('reintenta errores de red y tiene éxito', async () => {
    let n = 0;
    const r = await withRetry(async () => { if (++n < 3) throw err('network'); return 'ok'; }, { sleep: noSleep });
    expect(r).toBe('ok');
    expect(n).toBe(3);
  });

  it('reintenta 5xx hasta agotar y lanza el último error', async () => {
    let n = 0;
    await expect(withRetry(async () => { n++; throw err('server'); }, { retries: 2, sleep: noSleep })).rejects.toMatchObject({ kind: 'server' });
    expect(n).toBe(3);
  });

  it('no reintenta 4xx ni rechazos del sistema actual', async () => {
    for (const kind of ['client', 'rejected'] as const) {
      let n = 0;
      await expect(withRetry(async () => { n++; throw err(kind); }, { sleep: noSleep })).rejects.toMatchObject({ kind });
      expect(n).toBe(1);
    }
  });

  it('espera con backoff exponencial entre intentos', async () => {
    const waits: number[] = [];
    await withRetry(async () => { if (waits.length < 3) throw err('network'); return 1; }, { baseMs: 100, sleep: async (ms) => { waits.push(ms); } });
    expect(waits).toEqual([100, 200, 400]);
  });
});
