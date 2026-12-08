import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AxiosAdapter } from 'axios';
import { createApiClient } from '../api/client';
import { ApiError } from '../api/errors';
import { createPosnbr } from '../api/posnbr';
import { pagoBody } from '../api/pagoBody';
import { ventaBody } from '../api/ventaBody';
import { db } from './db';
import { discardRejected, drain, isMissingRejection, setPaymentSender, setSaleSender, setTurnoProvider } from './outbox';
import { createLayaway, openAccounts, registerPayment, sellOnCredit } from './creditService';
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
async function abono(input: Partial<Parameters<typeof registerPayment>[0]> & { id: string; kind: 'layaway' | 'credit'; /** Simula que el documento ya tiene IDMAEEDO conocido. */ idmaeedo?: number }) {
  setPaymentSender(null);
  const { id, kind, idmaeedo, ...rest } = input;
  const r = await registerPayment({ ...base, targets: [{ kind, id }], amount: 10000, method: 'cash', note: '', ...rest });
  setPaymentSender(sender());
  if (!r.ok) throw new Error(r.reason);
  if (idmaeedo !== undefined) for (const p of r.payments) await repos.payment.save({ ...p, idmaeedo });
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

  it('espgdo por documento: C si el saldo queda en 0, P si sigue con saldo', async () => {
    await db.receivables.bulkPut([
      { companyId: 'bdc', id: 'AP-ES1', kind: 'layaway', customerId: 'c3', customerName: 'Cliente', rfc: '', total: 20000, paid: 0, balance: 20000, createdAt: '2026-11-01', idmaeedo: 1 },
      { companyId: 'bdc', id: 'CR-ES2', kind: 'credit', customerId: 'c3', customerName: 'Cliente', rfc: '', total: 10000, paid: 0, balance: 10000, createdAt: '2026-11-02', dueDate: '2099-01-01', idmaeedo: 2 }
    ]);
    const [parcial] = await abono({ id: 'AP-ES1', kind: 'layaway', amount: 5000 });
    const [liquida] = await abono({ id: 'CR-ES2', kind: 'credit', amount: 10000 });
    expect((await bodyOf([parcial])).pagos[0]).toMatchObject({ saldo: 150, espgdo: 'P' });
    expect((await bodyOf([liquida])).pagos[0]).toMatchObject({ saldo: 0, espgdo: 'C' });
    await db.receivables.bulkDelete([['bdc', 'AP-ES1'], ['bdc', 'CR-ES2']]);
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
    const [p] = await abono({ id: 'AP-0001', kind: 'layaway', idmaeedo: 7001 });
    crearPago.mockResolvedValue({ duplicate: false, serverFolio: 'PG-S1' });
    const r = await drain();
    expect(r.ok).toHaveLength(1);
    expect(crearPago).toHaveBeenCalledWith(expect.objectContaining({ folio: p.id, cajero: 'Ana Martínez', kofu: 'JCR' }), `payment:bdc:${p.id}`);
    expect(await db.outbox.toArray()).toMatchObject([{ status: 'done', serverRef: 'PG-S1' }]);
  });

  it('sin conexión con el servidor sigue pendiente y corta la corrida', async () => {
    await abono({ id: 'AP-0001', kind: 'layaway', idmaeedo: 7001 });
    await abono({ id: 'AP-0001', kind: 'layaway', idmaeedo: 7001 });
    crearPago.mockRejectedValue(new ApiError('network', 'Sin conexión con el servidor.'));
    const r = await drain();
    expect(r.stalled).toBe('network');
    expect(crearPago).toHaveBeenCalledTimes(1);
    expect((await db.outbox.toArray()).every((x) => x.status === 'pending')).toBe(true);
  });

  it('un duplicado cuenta como enviado y un rechazo queda visible', async () => {
    await abono({ id: 'AP-0001', kind: 'layaway', idmaeedo: 7001 });
    crearPago.mockResolvedValue({ duplicate: true });
    expect((await drain()).ok).toHaveLength(1);
    await abono({ id: 'AP-0001', kind: 'layaway', idmaeedo: 7001 });
    crearPago.mockRejectedValue(new ApiError('client', 'x', 400, undefined, 'Documento no existe'));
    const r = await drain();
    expect(r.rejected[0].rejection.code).toBe('INVALID');
    expect(r.rejected[0].rejection.message).toContain('Documento no existe');
  });

  describe('IDMAEEDO de un documento creado en este POS', () => {
    const rec = (idmaeedo: number) => ({ companyId: 'bdc', id: 'AP-0001', kind: 'layaway' as const, customerId: 'c3', customerName: 'C', rfc: '', total: 1, paid: 0, balance: 1, createdAt: '2026-11-01', idmaeedo });
    afterEach(async () => { await db.receivables.delete(['bdc', 'AP-0001']); });

    it('sin IDMAEEDO local lo resuelve refrescando la cartera, lo manda y lo guarda en el pago', async () => {
      const [p] = await abono({ id: 'AP-0001', kind: 'layaway' });
      const refreshCartera = vi.fn(async () => { await db.receivables.put(rec(7777)); return true; });
      setPaymentSender(createPaymentSender({ crearPago, context: () => ctx, refreshCartera }));
      crearPago.mockResolvedValue({ duplicate: false });
      expect((await drain()).ok).toHaveLength(1);
      expect(refreshCartera).toHaveBeenCalledTimes(1);
      expect(crearPago.mock.calls[0][0].pagos[0]).toMatchObject({ IDMAEEDO: 7777, documento: 'AP-0001' });
      expect((await repos.payment.byId('bdc', p.id))?.idmaeedo).toBe(7777);
    });

    it('si el servidor aún no lo muestra no manda null: queda pendiente para reintentar', async () => {
      await abono({ id: 'AP-0001', kind: 'layaway' });
      setPaymentSender(createPaymentSender({ crearPago, context: () => ctx, refreshCartera: async () => true }));
      const r = await drain();
      expect(crearPago).not.toHaveBeenCalled();
      expect(r.ok).toHaveLength(0);
      expect(await db.outbox.toArray()).toMatchObject([{ status: 'pending' }]);
    });

    it('con IDMAEEDO ya conocido no consulta la cartera', async () => {
      await abono({ id: 'AP-0001', kind: 'layaway', idmaeedo: 5 });
      const refreshCartera = vi.fn(async () => true);
      setPaymentSender(createPaymentSender({ crearPago, context: () => ctx, refreshCartera }));
      crearPago.mockResolvedValue({ duplicate: false });
      await drain();
      expect(refreshCartera).not.toHaveBeenCalled();
      expect(crearPago.mock.calls[0][0].pagos[0].IDMAEEDO).toBe(5);
    });

    it('el IDMAEEDO que devuelve /ventas/ se guarda en la venta y se usa al abonar', async () => {
      setSaleSender(null); setPaymentSender(null);
      const r = await sellOnCredit({ ...base, customerId: 'c2', lines: cam });
      if (!r.ok) throw new Error(r.reason);
      const { createSaleSender } = await import('./saleSender');
      setSaleSender(createSaleSender({ crearVenta: async () => ({ duplicate: false, serverFolio: 'V1', serverId: 4242 }), context: () => ctx }));
      await drain();
      expect((await repos.sale.byId('bdc', r.sale.id))?.idmaeedo).toBe(4242);
      const ab = await registerPayment({ ...base, targets: [{ kind: 'credit', id: r.sale.id }], amount: 5000, method: 'cash', note: '' });
      if (!ab.ok) throw new Error(ab.reason);
      expect(ab.payments[0].idmaeedo).toBe(4242);
    });
  });

  describe('un folio, una cuenta por cobrar', () => {
    const rec = (id: string, kind: 'layaway' | 'credit') => ({ companyId: 'bdc', id, kind, customerId: 'c3', customerName: 'C', rfc: '', total: 100000, paid: 0, balance: 100000, createdAt: '2026-11-01', idmaeedo: 9 });
    afterEach(async () => { await db.receivables.where('companyId').equals('bdc').delete(); });

    it('apartado local + cartera con el mismo folio: solo la cuenta de la cartera', async () => {
      await db.receivables.put(rec('AP-0001', 'layaway'));
      const rows = (await openAccounts('bdc')).filter((a) => a.id === 'AP-0001');
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ kind: 'layaway', source: 'receivable' });
    });

    it('venta a crédito local con el mismo folio que la cartera (apartado) no se repite como crédito', async () => {
      setSaleSender(null);
      const r = await sellOnCredit({ ...base, customerId: 'c2', lines: cam });
      if (!r.ok) throw new Error(r.reason);
      await db.receivables.put({ ...rec(r.sale.id, 'layaway'), customerId: 'c2' });
      const rows = (await openAccounts('bdc')).filter((a) => a.id === r.sale.id);
      expect(rows).toHaveLength(1);
      expect(rows[0].kind).toBe('layaway');
    });

    it('un apartado local y su venta espejo sin origin no aparecen como crédito', async () => {
      const mirror = (await repos.sale.list('bdc')).find((s) => s.origin === 'layaway');
      if (!mirror) return;
      await repos.sale.save({ ...mirror, origin: undefined });
      const rows = (await openAccounts('bdc')).filter((a) => a.id === mirror.id);
      expect(rows.every((a) => a.kind === 'layaway')).toBe(true);
      await repos.sale.save(mirror);
    });
  });

  it('pago que ya no está en el equipo: rechazo MISSING con el folio; no se reintenta y se descarta con autorización y auditoría', async () => {
    const [p] = await abono({ id: 'AP-0001', kind: 'layaway', idmaeedo: 7001 });
    await db.payments.delete(['bdc', p.id]);
    const r = await drain();
    expect(crearPago).not.toHaveBeenCalled();
    expect(r.rejected[0].rejection).toMatchObject({ code: 'MISSING' });
    expect(r.rejected[0].rejection.message).toContain(p.id);
    const row = r.rejected[0].item;
    expect(isMissingRejection(row)).toBe(true);
    expect(await discardRejected(row.id, '')).toEqual({ ok: false, reason: 'authorization_required' });
    expect(await discardRejected(row.id, 'Gerente', 'Ana')).toEqual({ ok: true });
    expect(await db.outbox.get(row.id)).toMatchObject({ status: 'cancelled', serverRef: 'descartado' });
    expect((await db.audit.toArray()).some((a) => a.action === 'outbox.discard' && a.entity.includes(p.id) && a.authorizedBy === 'Gerente')).toBe(true);
    expect(useConnection.getState().pending).toBe(await db.outbox.where('status').anyOf('pending', 'rejected').count());
  });

  it('las filas rechazadas por versiones anteriores («No se encontró el pago …») también se pueden descartar; otros rechazos no', async () => {
    const legacy = { id: 'X1', idempotencyKey: 'payment:bdc:PG-X', type: 'payment' as const, companyId: 'bdc', payload: { paymentIds: ['PG-X'] }, status: 'rejected' as const, createdAt: '2026-11-01T00:00:00Z' };
    await db.outbox.bulkPut([
      { ...legacy, rejection: { code: 'INVALID', message: 'No se encontró el pago PG-X en este equipo.', action: '' } },
      { ...legacy, id: 'X2', idempotencyKey: 'k2', rejection: { code: 'INVALID', message: 'El servidor no aceptó los datos del pago.', action: '' } }
    ]);
    expect(await discardRejected('X1', 'Gerente')).toEqual({ ok: true });
    expect(await discardRejected('X2', 'Gerente')).toEqual({ ok: false, reason: 'invalid_state' });
  });

  it('un 4xx de /pagos/ se rechaza con texto de pago, no de venta', async () => {
    await abono({ id: 'AP-0001', kind: 'layaway', idmaeedo: 7001 });
    crearPago.mockRejectedValue(new ApiError('client', 'x', 400, undefined, 'Saldo insuficiente'));
    const r = await drain();
    expect(r.rejected[0].rejection.message).toBe('El servidor no aceptó los datos del pago. (Saldo insuficiente)');
  });

  it('el turno de la sesión se graba al encolar y viaja como turno; sin turno se manda el contador local', async () => {
    setTurnoProvider(() => '2');
    try {
      const [p] = await abono({ id: 'AP-0001', kind: 'layaway', idmaeedo: 7001, amount: 100 });
      expect((await db.outbox.toArray()).find((x) => x.type === 'payment')?.payload).toMatchObject({ turno: '2' });
      setTurnoProvider(() => '3'); // otro turno inicia sesión antes de que se envíe: se conserva el de la operación
      crearPago.mockResolvedValue({ duplicate: false });
      await drain();
      expect(crearPago.mock.calls[0][0]).toMatchObject({ folio: p.id, turno: 2 });
    } finally { setTurnoProvider(null); }
    await db.outbox.clear();
    crearPago.mockClear();
    const [q] = await abono({ id: 'AP-0001', kind: 'layaway', idmaeedo: 7001, amount: 100 });
    await drain();
    expect(crearPago.mock.calls[0][0]).toMatchObject({ turno: q.shiftNumber });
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
