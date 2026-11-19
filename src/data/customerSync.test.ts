import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Posnbr, RawCliente } from '../api/posnbr';
import { ApiError } from '../api/errors';
import { db } from './db';
import { syncCustomers } from './customerSync';
import type { Customer } from './types';

const raw = (Codigo: string, name = `CLIENTE ${Codigo}`): RawCliente => ({
  Codigo: Codigo.padEnd(12), RFC: 'XAXX010101000', RazonSocial: name, DiasCredito: 30, CreditoTotal: 1000
});
const local = (id: string, companyId = 'bdc'): Customer => ({ id, companyId, name: id, rfc: '', creditLimit: null, terms: 'Contado', balance: 0 });
const fake = (rows: RawCliente[], fail = false): Pick<Posnbr, 'clientesTodos'> => ({
  clientesTodos: async () => { if (fail) throw new ApiError('network', 'x'); return rows; }
});

describe('syncCustomers', () => {
  beforeEach(async () => { await db.customers.clear(); });

  it('guarda los clientes del backend y reemplaza los de prueba, conservando público y los creados en el dispositivo', async () => {
    await db.customers.bulkPut([local('public'), local('c1'), local('nABC123'), local('x1', 'rlr')]);
    const r = await syncCustomers(fake([raw('A1'), raw('A2')]), 'bdc');
    expect(r).toEqual({ ok: true, count: 2 });
    const ids = (await db.customers.where('companyId').equals('bdc').toArray()).map((c) => c.id).sort();
    expect(ids).toEqual(['A1', 'A2', 'nABC123', 'public']);
    expect(await db.customers.where('companyId').equals('rlr').count()).toBe(1);
  });

  it('conserva el saldo local de los clientes que coinciden', async () => {
    await db.customers.put({ ...local('A1'), balance: 12300, overdue: true });
    await syncCustomers(fake([raw('A1')]), 'bdc');
    expect(await db.customers.get(['bdc', 'A1'])).toMatchObject({ balance: 12300, overdue: true, creditLimit: 100000 });
  });

  it('si el backend falla no borra nada y reporta el error', async () => {
    await db.customers.put(local('c1'));
    const r = await syncCustomers(fake([], true), 'bdc');
    expect(r).toMatchObject({ ok: false, error: { kind: 'network' } });
    expect(await db.customers.get(['bdc', 'c1'])).toBeDefined();
  });
});
