import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { refreshCustomer } from './customerRefresh';
import type { RawCliente } from '../api/posnbr';

const raw = (o: Partial<RawCliente> = {}): RawCliente => ({
  Codigo: ' T1   ', RFC: 'AAA010101AAA', RazonSocial: 'TALLER UNO', DiasCredito: 0, CreditoTotal: 0, tipoCLiente: 'TALLER', Descuento_Taller: 15, ...o
});

beforeEach(async () => {
  await db.customers.clear();
  await db.customers.put({ id: 'T1', companyId: 'bdc', name: 'Taller viejo', rfc: '', creditLimit: null, terms: 'Contado', balance: 5000, overdue: true, type: 'publico' });
});

describe('refreshCustomer', () => {
  it('trae el tipo y descuento nuevos y conserva el saldo local', async () => {
    const c = await refreshCustomer({ cliente: async () => raw() }, 'bdc', 'T1');
    expect(c).toMatchObject({ name: 'TALLER UNO', type: 'taller', workshopDiscount: 15, balance: 5000, overdue: true });
    expect((await db.customers.get(['bdc', 'T1']))?.type).toBe('taller');
  });
  it('sin datos, con error o con otro cliente devuelve el local', async () => {
    expect((await refreshCustomer({ cliente: async () => null }, 'bdc', 'T1'))?.name).toBe('Taller viejo');
    expect((await refreshCustomer({ cliente: async () => { throw new Error('x'); } }, 'bdc', 'T1'))?.name).toBe('Taller viejo');
    expect((await refreshCustomer({ cliente: async () => raw({ Codigo: 'OTRO' }) }, 'bdc', 'T1'))?.name).toBe('Taller viejo');
  });
  it('público en general y clientes desconocidos no consultan al backend', async () => {
    let calls = 0;
    const api = { cliente: async () => { calls++; return raw(); } };
    expect(await refreshCustomer(api, 'bdc', 'public')).toBeUndefined();
    expect(await refreshCustomer(api, 'bdc', 'NOPE')).toBeUndefined();
    expect(calls).toBe(0);
  });
});

describe('consulta parcial por código (sin crédito ni correo)', () => {
  it('actualiza tipo y factores de un cliente guardado sin ellos y conserva crédito, correo y saldo', async () => {
    await db.customers.put({ id: 'C50709', companyId: 'bdc', name: 'OSCAR', rfc: '', creditLimit: 4200000, terms: 'Crédito 30 días', balance: 2453407, overdue: true, email: 'o@x.mx' });
    const c = await refreshCustomer({
      cliente: async () => ({ Codigo: 'C50709', RazonSocial: 'OSCAR MORALES GARCIA', RFC: 'MOGO840101UJ8', tipoCLiente: 'MAYOREO', DESIMPOR: 0.79, FABRICA: 0.79, LLAYCAM: 0.79 })
    }, 'bdc', 'C50709');
    expect(c).toMatchObject({ type: 'mayoreo', factors: { llaycam: 0.79 }, creditLimit: 4200000, terms: 'Crédito 30 días', balance: 2453407, overdue: true, email: 'o@x.mx', rfc: 'MOGO840101UJ8' });
  });
});
