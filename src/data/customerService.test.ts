import type { AxiosAdapter } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clienteBody } from '../api/clienteBody';
import { createApiClient } from '../api/client';
import { ApiError } from '../api/errors';
import { createPosnbr } from '../api/posnbr';
import { createCustomer } from './customerService';
import { db } from './db';
import type { Customer } from './types';

const cust: Customer = {
  id: 'CT001', companyId: 'bdc', name: ' Taller La Cadena ', rfc: 'XAXX010101000', phone: '618 000 0000', email: 'a@b.mx', address: 'Calle 1',
  state: 'Durango', stateCode: '010', municipality: 'Canatlan', municipalityCode: '001', creditLimit: null, terms: 'Sin crédito', balance: 0
};
const key = 'k1';

beforeEach(async () => { await db.customers.clear(); });

describe('cuerpo de POST /clientes/', () => {
  it('mapea los campos, usa lista pública y sin crédito, y omite los vacíos', () => {
    expect(clienteBody(cust)).toEqual({
      Codigo: 'CT001', RFC: 'XAXX010101000', RazonSocial: ' Taller La Cadena ', Pais: 'MEX', DiasCredito: 0, CreditoTotal: 0, tipoCLiente: 'PUBLICO', LVEN: 'TABPPZ1P',
      Direccion: 'Calle 1', Estado: 'Durango', KOCI: '010', Municipio: 'Canatlan', KOCM: '001', Telefono: '618 000 0000', Email: 'a@b.mx'
    });
    const min = clienteBody({ id: 'N1', companyId: 'bdc', name: 'X', rfc: 'XAXX010101000', creditLimit: null, terms: '', balance: 0 });
    expect(Object.keys(min).sort()).toEqual(['Codigo', 'CreditoTotal', 'DiasCredito', 'LVEN', 'Pais', 'RFC', 'RazonSocial', 'tipoCLiente']);
  });
});

describe('POST /clientes/', () => {
  it('envía el cuerpo con Idempotency-Key a /clientes/', async () => {
    const seen: { url?: string; method?: string; key?: unknown; body?: unknown }[] = [];
    const adapter: AxiosAdapter = async (config) => {
      seen.push({ url: config.url, method: config.method, key: config.headers?.['Idempotency-Key'], body: JSON.parse(String(config.data)) });
      return { data: { success: true }, status: 200, statusText: '', headers: {}, config };
    };
    const api = createPosnbr(createApiClient({ baseURL: 'http://x/api/posnbr', adapter }));
    expect(await api.crearCliente(clienteBody(cust), key)).toMatchObject({ duplicate: false });
    expect(seen[0]).toMatchObject({ url: '/clientes/', method: 'post', key: 'k1', body: { Codigo: 'CT001' } });
  });

  it('success:false → ApiError', async () => {
    const adapter: AxiosAdapter = async (config) => ({ data: { success: false, message: 'RFC inválido' }, status: 200, statusText: '', headers: {}, config });
    const api = createPosnbr(createApiClient({ baseURL: 'http://x/api/posnbr', adapter }));
    await expect(api.crearCliente(clienteBody(cust), key)).rejects.toMatchObject({ kind: 'client' });
  });
});

describe('createCustomer (alta en línea)', () => {
  it('éxito: guarda local y manda el cuerpo con la misma key', async () => {
    const send = vi.fn(async () => ({ duplicate: false }));
    const r = await createCustomer(cust, { mode: 'api', send, idempotencyKey: key });
    expect(r.ok).toBe(true);
    expect(send).toHaveBeenCalledWith(clienteBody(cust), 'k1');
    expect(await db.customers.toArray()).toHaveLength(1);
  });

  it('rechazo del servidor: no se guarda local y se muestra el detalle', async () => {
    const send = vi.fn(async () => { throw new ApiError('client', 'x', 400, undefined, 'RFC inválido'); });
    const r = await createCustomer(cust, { mode: 'api', send, idempotencyKey: key });
    expect(r).toMatchObject({ ok: false, retryable: false });
    expect((r as { message: string }).message).toContain('RFC inválido');
    expect(await db.customers.toArray()).toHaveLength(0);
  });

  it('sin red: bloquea (reintentable) y no guarda', async () => {
    const send = vi.fn(async () => { throw new ApiError('network', 'x'); });
    const r = await createCustomer(cust, { mode: 'api', send, idempotencyKey: key });
    expect(r).toMatchObject({ ok: false, retryable: true });
    expect(await db.customers.toArray()).toHaveLength(0);
  });

  it('duplicado en el servidor: error, no se guarda', async () => {
    const r = await createCustomer(cust, { mode: 'api', send: async () => ({ duplicate: true }), idempotencyKey: key });
    expect(r.ok).toBe(false);
    expect(await db.customers.toArray()).toHaveLength(0);
  });

  it('modo mock: solo local, sin enviar', async () => {
    const send = vi.fn();
    expect((await createCustomer(cust, { mode: 'mock', send, idempotencyKey: key })).ok).toBe(true);
    expect(send).not.toHaveBeenCalled();
    expect(await db.customers.toArray()).toHaveLength(1);
  });
});
