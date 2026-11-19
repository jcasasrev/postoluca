import { beforeAll, describe, expect, it } from 'vitest';
import { db } from './db';
import { createLayaway, openAccounts, registerPayment, sellOnCredit } from './creditService';
import { repos } from './repositories';
import { seedIfEmpty } from './seed';

beforeAll(async () => {
  await seedIfEmpty();
});

const base = { companyId: 'bdc', branch: 'principal' as const, cashier: 'Ana Martínez' };
const cam = [{ productId: 'b1', qty: 1, unitPrice: 14900 }];

describe('sellOnCredit', () => {
  it('carga la cuenta del cliente sin tocar la caja de efectivo', async () => {
    const shift = (await repos.shift.get('bdc', 'principal'))!;
    const r = await sellOnCredit({ ...base, customerId: 'c2', lines: cam });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.sale).toMatchObject({ method: 'credit', creditBalance: 14900, creditPaid: 0, status: 'Pendiente' });
    expect((await repos.customer.byId('bdc', 'c2'))!.balance).toBe(153900);
    const after = (await repos.shift.get('bdc', 'principal'))!;
    expect(after.creditSales).toBe(shift.creditSales + 14900);
    expect(after.cashSales).toBe(shift.cashSales);
  });

  it('rechaza clientes sin crédito (público y solo apartados)', async () => {
    expect(await sellOnCredit({ ...base, customerId: 'public', lines: cam })).toMatchObject({ ok: false, reason: 'no_credit' });
    expect(await sellOnCredit({ ...base, customerId: 'c3', lines: cam })).toMatchObject({ ok: false, reason: 'no_credit' });
  });

  it('exceder el límite exige autorización de supervisor', async () => {
    const big = [{ productId: 'b4', qty: 3, unitPrice: 189000 }];
    expect(await sellOnCredit({ ...base, customerId: 'c4', lines: big })).toMatchObject({ ok: false, reason: 'limit' });
    expect(await sellOnCredit({ ...base, customerId: 'c4', lines: big, authorizedExcess: true })).toMatchObject({ ok: true });
  });

  it('un cliente en mora queda bloqueado hasta desbloqueo con permiso', async () => {
    await repos.sale.save({
      id: 'T-OLD', companyId: 'bdc', branch: 'principal', createdAt: new Date().toISOString(), customerId: 'c1',
      customerName: 'María Fernanda Ruiz', rfc: '', total: 1000, method: 'credit', methodLabel: 'Crédito 30 días',
      status: 'Pendiente', shiftNumber: 1, lines: [], creditPaid: 0, creditBalance: 1000, creditDue: '2020-01-01'
    });
    expect(await sellOnCredit({ ...base, customerId: 'c1', lines: cam })).toMatchObject({ ok: false, reason: 'overdue' });
    expect(await sellOnCredit({ ...base, customerId: 'c1', lines: cam, authorizedUnlock: true })).toMatchObject({ ok: true });
  });
});

describe('createLayaway', () => {
  const lines = [{ productId: 'b6', qty: 1, unitPrice: 94500 }];

  it('exige cliente identificado', async () => {
    expect(await createLayaway({ ...base, customerId: 'public', lines, deposit: 18900, method: 'cash', termDays: 90 }))
      .toMatchObject({ ok: false, reason: 'customer_required' });
  });

  it('rechaza anticipos menores al 20%', async () => {
    expect(await createLayaway({ ...base, customerId: 'c1', lines, deposit: 10000, method: 'cash', termDays: 90 }))
      .toMatchObject({ ok: false, reason: 'deposit', minimum: 18900 });
  });

  it('crea el apartado, reserva inventario y registra el anticipo en caja', async () => {
    const stock = (await repos.product.byId('bdc', 'b6'))!.stock.principal;
    const shift = (await repos.shift.get('bdc', 'principal'))!;
    const r = await createLayaway({ ...base, customerId: 'c1', lines, deposit: 18900, method: 'cash', termDays: 90 });
    expect(r.ok && r.layaway).toMatchObject({ total: 94500, deposit: 18900, balance: 75600, status: 'Activo' });
    expect(r.ok && r.layaway.id).toMatch(/^T-\d{6}$/); // folio de venta, ya no AP-
    expect((await repos.product.byId('bdc', 'b6'))!.stock.principal).toBe(stock - 1);
    expect((await repos.shift.get('bdc', 'principal'))!.cashSales).toBe(shift.cashSales + 18900);
  });
});

describe('registerPayment', () => {
  it('abona a un apartado y registra el pago en caja', async () => {
    const shift = (await repos.shift.get('bdc', 'principal'))!;
    const r = await registerPayment({ ...base, targets: [{ kind: 'layaway', id: 'AP-0001' }], amount: 50000, method: 'cash', note: '' });
    expect(r.ok).toBe(true);
    expect((await repos.layaway.byId('bdc', 'AP-0001'))!.balance).toBe(109000);
    expect((await repos.shift.get('bdc', 'principal'))!.cashSales).toBe(shift.cashSales + 50000);
    expect(await repos.payment.byId('bdc', 'PG-0003')).toBeTruthy();
  });

  it('rechaza un pago mayor al saldo abierto', async () => {
    const r = await registerPayment({ ...base, targets: [{ kind: 'layaway', id: 'AP-0001' }], amount: 999999, method: 'cash', note: '' });
    expect(r).toMatchObject({ ok: false, reason: 'exceeds' });
  });

  it('al liquidar un apartado cambia a Liquidado', async () => {
    await registerPayment({ ...base, targets: [{ kind: 'layaway', id: 'AP-0001' }], amount: 109000, method: 'card', bank: 'BBVA', note: '' });
    expect((await repos.layaway.byId('bdc', 'AP-0001'))!.status).toBe('Liquidado');
  });

  it('abona a un crédito y repone el crédito disponible del cliente', async () => {
    const before = (await repos.customer.byId('bdc', 'c2'))!.balance;
    const r = await registerPayment({ ...base, targets: [{ kind: 'credit', id: 'T-001276' }], amount: 139000, method: 'transfer', note: '' });
    expect(r.ok).toBe(true);
    expect((await repos.sale.byId('bdc', 'T-001276'))!).toMatchObject({ creditBalance: 0, creditPaid: 189000 });
    expect((await repos.customer.byId('bdc', 'c2'))!.balance).toBe(before - 139000);
  });

  it('openAccounts lista apartados y créditos con saldo', async () => {
    const accounts = await openAccounts('bdc');
    expect(accounts.every((a) => a.balance > 0)).toBe(true);
    expect(accounts.map((a) => a.id)).toContain('AP-0002');
    expect(accounts.map((a) => a.id)).not.toContain('AP-0001');
  });

  it('turno cerrado bloquea los cobros', async () => {
    const shift = (await repos.shift.get('bdc', 'principal'))!;
    await repos.shift.save({ ...shift, open: false });
    const r = await registerPayment({ ...base, targets: [{ kind: 'layaway', id: 'AP-0002' }], amount: 1000, method: 'cash', note: '' });
    expect(r).toMatchObject({ ok: false, reason: 'shift_closed' });
    expect((await db.payments.count()) > 0).toBe(true);
  });
});
