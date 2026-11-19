import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AxiosAdapter } from 'axios';
import { createApiClient } from '../api/client';
import { ApiError } from '../api/errors';
import { createPosnbr } from '../api/posnbr';
import { pagoBody } from '../api/pagoBody';
import { ventaBody } from '../api/ventaBody';
import { db } from './db';
import { drain, setPaymentSender, setSaleSender } from './outbox';
import { createLayaway, registerPayment, sellOnCredit } from './creditService';
import { createPaymentSender } from './paymentSender';
import { repos } from './repositories';
import { seedIfEmpty } from './seed';
import { useConnection } from '../stores/connection';

const base = { companyId: 'bdc', branch: 'principal' as const, cashier: 'Ana Martínez', cashierCode: 'JCR' };
const ctx = { kosu: '101', kobo: '101', caja: 'C01', modalidad: 'X01' };
const crearPago = vi.fn();
const sender = () => createPaymentSender({ crearPago, context: () => ctx });
const cam = [{ productId: 'b1', qty: 1, unitPrice: 14900 }];

beforeAll(async () => { await seedIfEmpty(); });
beforeEach(async () => {
  await db.outbox.clear();
  crearPago.mockReset();
  useConnection.getState().setOnline(true);
  setPaymentSender(sender());
});
afterEach(() => { setPaymentSender(null); setSaleSender(null); });

/** Registra un abono sin que el envío automático de fondo se adelante a la prueba. */
async function abono(input: Partial<Parameters<typeof registerPayment>[0]> & { id: string; kind: 'layaway' | 'credit' }) {
  setPaymentSender(null);
  const { id, kind, ...rest } = input;
  const r = await registerPayment({ ...base, targets: [{ kind, id }], amount: 10000, method: 'cash', note: '', ...rest });
  setPaymentSender(sender());
  if (!r.ok) throw new Error(r.reason);
  return r.payments;
}

describe('cuerpo de POST /pagos/', () => {
  const bodyOf = async (ps: Array<{ id: string }>) => pagoBody((await Promise.all(ps.map((p) => repos.payment.byId('bdc', p.id)))).map((x) => x!), { ...ctx, cajero: 'Ana', kofu: 'JCR' });

  it('abono a un apartado: pago general y un elemento por documento con su saldo', async () => {
    const [p] = await abono({ id: 'AP-0001', kind: 'layaway' });
    const b = await bodyOf([p]);
    expect(b).toMatchObject({
      folio: p.id, sucursal: '101', bodega: '101', caja: 'C01', modalidad: 'X01', cajero: 'Ana', concepto: 'ABONO', forma: 'EFECTIVO', monto: 100,
      pagos: [{ folio: p.id, IDMAEEDO: null, documento: 'AP-0001', tipo: 'APARTADO', monto: 100, importe: 100, saldoanterior: p.balanceBefore / 100, saldo: p.balanceAfter / 100 }]
    });
    expect(b.cliente.codigo).toBeTruthy();
    expect(b).not.toHaveProperty('banco');
    expect(b).not.toHaveProperty('IDMAEEDO');
  });

  it('el pago general lleva forma, banco y referencia: tarjeta con banco, transferencia solo referencia, efectivo ninguno', async () => {
    const [card] = await abono({ id: 'AP-0001', kind: 'layaway', method: 'card', bank: 'Santander', reference: ' A123 ' });
    const [tr] = await abono({ id: 'AP-0001', kind: 'layaway', method: 'transfer', bank: 'BBVA', reference: 'CR-9' });
    const [cash] = await abono({ id: 'AP-0001', kind: 'layaway', method: 'cash', bank: 'BBVA', reference: 'x' });
    expect(await bodyOf([card])).toMatchObject({ forma: 'TARJETA', banco: 'Santander', referencia: 'A123' });
    const t = await bodyOf([tr]);
    expect(t).toMatchObject({ forma: 'TRANSFERENCIA', referencia: 'CR-9' });
    expect(t).not.toHaveProperty('banco');
    const c = await bodyOf([cash]);
    expect(c).not.toHaveProperty('banco');
    expect(c).not.toHaveProperty('referencia');
  });

  it('un pago a varios documentos: un solo cuerpo, monto general = suma y cada elemento con su IDMAEEDO', async () => {
    await db.receivables.bulkPut([
      { companyId: 'bdc', id: 'AP-RC1', kind: 'layaway', customerId: 'c3', customerName: 'Cliente', rfc: '', total: 50000, paid: 0, balance: 50000, createdAt: '2026-11-01', idmaeedo: 111 },
      { companyId: 'bdc', id: 'CR-RC2', kind: 'credit', customerId: 'c3', customerName: 'Cliente', rfc: '', total: 30000, paid: 0, balance: 30000, createdAt: '2026-11-02', dueDate: '2099-01-01', idmaeedo: 222 }
    ]);
    setPaymentSender(null);
    const r = await registerPayment({ ...base, targets: [{ kind: 'layaway', id: 'AP-RC1' }, { kind: 'credit', id: 'CR-RC2' }], amount: 60000, method: 'cash', note: 'Cobranza' });
    setPaymentSender(sender());
    if (!r.ok) throw new Error(r.reason);
    const b = await bodyOf(r.payments);
    expect(b).toMatchObject({ forma: 'EFECTIVO', monto: 600, nota: 'Cobranza' });
    expect(b.pagos.map((x) => [x.IDMAEEDO, x.documento, x.tipo])).toEqual(expect.arrayContaining([[111, 'AP-RC1', 'APARTADO'], [222, 'CR-RC2', 'CREDITO']]));
    expect(b.pagos.reduce((t, x) => t + x.monto, 0)).toBe(600);
    // una sola fila en la cola y un solo POST para toda la cobranza
    expect(await db.outbox.count()).toBe(1);
    crearPago.mockResolvedValue({ duplicate: false });
    await drain();
    expect(crearPago).toHaveBeenCalledTimes(1);
    expect(crearPago).toHaveBeenCalledWith(expect.objectContaining({ monto: 600 }), `payment:bdc:${r.payments[0].id}`);
    await db.receivables.bulkDelete([['bdc', 'AP-RC1'], ['bdc', 'CR-RC2']]);
  });

  it('el anticipo del apartado viaja en la venta (con su banco), no en /pagos/', async () => {
    setPaymentSender(null);
    const r = await createLayaway({ ...base, customerId: 'c3', lines: [{ productId: 'b1', qty: 1, unitPrice: 14900 }], deposit: 3000, method: 'card', bank: 'HSBC' });
    setPaymentSender(sender());
    if (!r.ok) throw new Error(r.reason);
    expect((await db.outbox.toArray()).some((x) => x.type === 'payment')).toBe(false);
    const b = ventaBody((await repos.sale.byId('bdc', r.layaway.id))!, { ...ctx, cajero: 'Ana', kofu: 'JCR' });
    expect(b.pagos).toEqual([{ tidp: 'TAR', forma: 'TARJETA', monto: 30, importe: 30, cambio: 0, banco: 'HSBC' }]);
  });

  it('tarjeta sin banco se rechaza al registrar el pago y el anticipo', async () => {
    expect(await registerPayment({ ...base, targets: [{ kind: 'layaway', id: 'AP-0001' }], amount: 100, method: 'card', note: '' })).toMatchObject({ ok: false, reason: 'bank_required' });
    expect(await createLayaway({ ...base, customerId: 'c3', lines: cam, deposit: 3000, method: 'card' })).toMatchObject({ ok: false, reason: 'bank_required' });
  });
});

describe('envío de pagos desde la outbox', () => {
  it('éxito: una fila por cobranza, Idempotency-Key estable y cajero', async () => {
    const [p] = await abono({ id: 'AP-0001', kind: 'layaway' });
    crearPago.mockResolvedValue({ duplicate: false, serverFolio: 'PG-S1' });
    const r = await drain();
    expect(r.ok).toHaveLength(1);
    expect(crearPago).toHaveBeenCalledWith(expect.objectContaining({ folio: p.id, cajero: 'Ana Martínez', kofu: 'JCR' }), `payment:bdc:${p.id}`);
    expect(await db.outbox.toArray()).toMatchObject([{ status: 'done', serverRef: 'PG-S1' }]);
  });

  it('sin conexión con el servidor sigue pendiente y corta la corrida', async () => {
    await abono({ id: 'AP-0001', kind: 'layaway' });
    await abono({ id: 'AP-0001', kind: 'layaway' });
    crearPago.mockRejectedValue(new ApiError('network', 'Sin conexión con el servidor.'));
    const r = await drain();
    expect(r.stalled).toBe('network');
    expect(crearPago).toHaveBeenCalledTimes(1);
    expect((await db.outbox.toArray()).every((x) => x.status === 'pending')).toBe(true);
  });

  it('un duplicado cuenta como enviado y un rechazo queda visible', async () => {
    await abono({ id: 'AP-0001', kind: 'layaway' });
    crearPago.mockResolvedValue({ duplicate: true });
    expect((await drain()).ok).toHaveLength(1);
    await abono({ id: 'AP-0001', kind: 'layaway' });
    crearPago.mockRejectedValue(new ApiError('client', 'x', 400, undefined, 'Documento no existe'));
    const r = await drain();
    expect(r.rejected[0].rejection.code).toBe('INVALID');
    expect(r.rejected[0].rejection.message).toContain('Documento no existe');
  });

  it('sin enviador de pagos (mock) la cola sigue usando el simulador', async () => {
    setPaymentSender(null);
    await registerPayment({ ...base, targets: [{ kind: 'layaway', id: 'AP-0001' }], amount: 10000, method: 'cash', note: '' });
    expect((await drain()).ok).toHaveLength(1);
    expect(crearPago).not.toHaveBeenCalled();
  });
});

describe('crearPago (cliente HTTP)', () => {
  function api(handler: (cfg: { url?: string; headers: Record<string, unknown> }) => { status: number; data: unknown }) {
    const adapter: AxiosAdapter = async (config) => {
      const r = handler({ url: config.url, headers: Object.fromEntries(Object.entries(config.headers.toJSON() as Record<string, unknown>)) });
      const res = { data: r.data, status: r.status, statusText: '', headers: {}, config };
      if (r.status >= 400) throw Object.assign(new Error('x'), { isAxiosError: true, response: res, config });
      return res;
    };
    return createPosnbr(createApiClient({ baseURL: 'http://x/api/posnbr', adapter }));
  }
  const body = { folio: 'PG-1' } as never;

  it('envía a /pagos/ con la Idempotency-Key y devuelve el folio del servidor', async () => {
    let seen: { url?: string; headers: Record<string, unknown> } | undefined;
    const a = api((c) => { seen = c; return { status: 200, data: { success: true, folio: 'P-9' } }; });
    expect(await a.crearPago(body, 'payment:bdc:PG-1')).toEqual({ duplicate: false, serverFolio: 'P-9' });
    expect(seen?.url).toBe('/pagos/');
    expect(seen?.headers['Idempotency-Key']).toBe('payment:bdc:PG-1');
  });

  it('409 es duplicado y success:false es error con el mensaje del servidor', async () => {
    expect(await api(() => ({ status: 409, data: {} })).crearPago(body, 'k')).toEqual({ duplicate: true });
    await expect(api(() => ({ status: 200, data: { success: false, message: 'Saldo' } })).crearPago(body, 'k')).rejects.toMatchObject({ kind: 'client', detail: 'Saldo' });
  });
});
