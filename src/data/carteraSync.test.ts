import { beforeEach, describe, expect, it } from 'vitest';
import { ApiError } from '../api/errors';
import { kindOf, mapCartera, type RawCartera } from '../api/posnbr';
import { db } from './db';
import { syncCartera } from './carteraSync';
import { registerPayment, openAccounts } from './creditService';
import { seedIfEmpty, purgeDemoAccounts, SEEDS } from './seed';

const raw = (o: Partial<RawCartera> = {}): RawCartera => ({
  TipoDoc: 'BLV', NumeroDocumento: 'X01V136294', CodigoCliente: 'C50703       ', RFC: 'BADA450426EK4',
  Femision: '2021-12-15T00:00:00.000Z', Fvencimiento: '2022-01-14T00:00:00.000Z',
  Importe: 36481.61, Abono: 25558.14, Saldo: 10923.470000000001, RazonSocial: 'ADRIAN BARRAZA DUARTE      ', TipoCredito: 'Credito', ...o
});
const api = (rows: RawCartera[], fail = false) => ({ cartera: async () => { if (fail) throw new ApiError('network', 'x'); return rows; } });

describe('mapCartera', () => {
  it('conserva IDMAEEDO (número o texto) y lo omite si viene vacío', () => {
    expect(mapCartera(raw({ IDMAEEDO: 1234 }), 'bdc').idmaeedo).toBe(1234);
    expect(mapCartera(raw({ IDMAEEDO: ' 5678 ' }), 'bdc').idmaeedo).toBe(5678);
    expect(mapCartera(raw({ IDMAEEDO: 'AB-1' }), 'bdc').idmaeedo).toBe('AB-1');
    expect(mapCartera(raw({ IDMAEEDO: null }), 'bdc')).not.toHaveProperty('idmaeedo');
    expect(mapCartera(raw(), 'bdc')).not.toHaveProperty('idmaeedo');
  });
  it('limpia CHAR, pasa a centavos sin ruido flotante y recorta fechas', () => {
    expect(mapCartera(raw(), 'bdc')).toEqual({
      companyId: 'bdc', id: 'X01V136294', kind: 'credit', customerId: 'C50703', customerName: 'ADRIAN BARRAZA DUARTE', rfc: 'BADA450426EK4',
      total: 3648161, paid: 2555814, balance: 1092347, createdAt: '2021-12-15', dueDate: '2022-01-14'
    });
  });
  it('clasifica con TipoCredito, tolerando espacios, acentos y mayúsculas', () => {
    expect(kindOf('Apartado', 'C1')).toBe('layaway');
    expect(kindOf('Credito', 'C1')).toBe('credit');
    expect(kindOf('  Crédito  ', 'C1')).toBe('credit');
    expect(kindOf('APARTADO', 'C1')).toBe('layaway');
  });
  it('el campo manda sobre el prefijo del código', () => {
    expect(kindOf('Credito', 'APTDO1')).toBe('credit');
  });
  it('sin campo o desconocido, respalda por prefijo APT', () => {
    expect(kindOf(undefined, 'APTDO101913  ')).toBe('layaway');
    expect(kindOf('Otro', 'C1000000')).toBe('credit');
  });
});

describe('syncCartera', () => {
  beforeEach(async () => { await seedIfEmpty(); await db.receivables.clear(); });

  it('reemplaza la caché de la empresa, descarta saldos en cero y fija el saldo del cliente', async () => {
    await db.customers.put({ id: 'C50703', companyId: 'bdc', name: 'ADRIAN', rfc: 'X', creditLimit: null, terms: 'Contado', balance: 5 });
    expect(await syncCartera(api([raw(), raw({ NumeroDocumento: 'Z', Saldo: 0 })]), 'bdc', '101')).toEqual({ ok: true, count: 1 });
    expect((await db.receivables.toArray()).map((r) => r.id)).toEqual(['X01V136294']);
    expect((await db.customers.get(['bdc', 'C50703']))).toMatchObject({ balance: 1092347, overdue: true });
  });

  it('si falla, la caché anterior queda intacta', async () => {
    await syncCartera(api([raw()]), 'bdc', '101');
    expect((await syncCartera(api([], true), 'bdc', '101')).ok).toBe(false);
    expect(await db.receivables.count()).toBe(1);
  });

  it('openAccounts incluye la cartera y un pago baja su saldo y el del cliente', async () => {
    await purgeDemoAccounts();
    await db.customers.put({ id: 'C50703', companyId: 'bdc', name: 'ADRIAN', rfc: 'X', creditLimit: null, terms: 'Contado', balance: 0 });
    await syncCartera(api([raw()]), 'bdc', '101');
    const acc = (await openAccounts('bdc')).find((a) => a.id === 'X01V136294');
    expect(acc).toMatchObject({ kind: 'credit', balance: 1092347, source: 'receivable' });
    await db.shifts.toCollection().modify((s) => { if (s.companyId === 'bdc') s.open = true; });
    const r = await registerPayment({ companyId: 'bdc', branch: 'principal', cashier: 'x', targets: [{ kind: 'credit', id: 'X01V136294' }], amount: 92347, method: 'cash', note: '' });
    expect(r.ok).toBe(true);
    expect((await db.receivables.get(['bdc', 'X01V136294']))).toMatchObject({ balance: 1000000, paid: 2648161 });
  });
});

describe('purgeDemoAccounts', () => {
  it('retira ventas a crédito, apartados y pagos de la semilla', async () => {
    await seedIfEmpty();
    await purgeDemoAccounts();
    expect(await db.layaways.count()).toBe(0);
    const seedPays = new Set(SEEDS.flatMap((x) => x.payments.map((p) => p.id)));
    expect((await db.payments.toArray()).some((p) => seedPays.has(p.id))).toBe(false);
    expect((await db.sales.toArray()).some((s) => s.method === 'credit')).toBe(false);
  });

  it('no borra un pago real que reutilizó un folio de la semilla y adelanta el contador de pagos', async () => {
    await seedIfEmpty();
    const real = { ...SEEDS[0].payments[0], amount: 12345, customerName: 'Cliente real', uuid: undefined };
    await db.payments.put(real);
    await db.folios.put({ key: 'bdc:all:payment', next: 1 });
    await purgeDemoAccounts();
    expect(await db.payments.get(['bdc', real.id])).toMatchObject({ amount: 12345, customerName: 'Cliente real' });
    expect((await db.folios.get('bdc:all:payment'))?.next).toBeGreaterThanOrEqual(3);
    await db.payments.delete(['bdc', real.id]);
  });
});
