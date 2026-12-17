import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AxiosAdapter } from 'axios';
import { createApiClient } from '../api/client';
import { ApiError } from '../api/errors';
import { createPosnbr } from '../api/posnbr';
import { ventaBody } from '../api/ventaBody';
import { db } from './db';
import { drain, enqueue, MAX_SERVER_ATTEMPTS, retry, setPaymentSender, setSaleSender } from './outbox';
import { completeSale } from './saleService';
import { createLayaway, sellOnCredit } from './creditService';
import { createPaymentSender } from './paymentSender';
import { createSaleSender } from './saleSender';
import { printableFolio } from './saleFolio';
import { repos } from './repositories';
import { seedIfEmpty } from './seed';
import { clearProductIndex } from './repositories/product.repo';
import { useConnection } from '../stores/connection';

const base = { companyId: 'bdc', branch: 'principal' as const, cashier: 'Ana Martínez', cashierCode: 'JCR' };
const ctx = { kosu: '101', kobo: '101', caja: 'C01', modalidad: 'X01' };
const crearVenta = vi.fn();
const sender = () => createSaleSender({ crearVenta, context: () => ctx });

beforeAll(async () => { await seedIfEmpty(); });
beforeEach(async () => {
  await db.outbox.clear();
  crearVenta.mockReset();
  useConnection.getState().setOnline(true);
  setSaleSender(sender());
});
afterEach(() => setSaleSender(null));

async function sale(qty = 1) {
  setSaleSender(null); // sin envío automático: cada prueba llama a drain a mano
  const r = await completeSale({ ...base, customerId: 'public', lines: [{ productId: 'b1', qty, unitPrice: 14900 }], payments: [{ method: 'cash', amount: 20000 * qty }] });
  setSaleSender(sender());
  if (!r.ok) throw new Error(r.reason);
  return r.sale;
}

describe('cuerpo de POST /ventas/', () => {
  it('las unidades y la equivalencia del producto se congelan en la venta y el encabezado es la suma de las partidas', async () => {
    const p = (await repos.product.byId('bdc', 'b1'))!;
    await db.products.put({ ...p, unit1: 'CJ', unit2: 'PZ', rludpr: 12 });
    clearProductIndex();
    let s;
    try { s = await sale(3); } finally { await db.products.put(p); clearProductIndex(); }
    const b = ventaBody((await repos.sale.byId('bdc', s.id))!, { ...ctx, cajero: 'Ana', kofu: 'JCR' });
    expect(b.partidas[0]).toMatchObject({ unidad1: 'CJ', unidad2: 'PZ', udtrpr: 1, rludpr: 12 });
    expect(b.partidas.reduce((t, x) => t + x.iva, 0)).toBeCloseTo(b.iva, 2);
    expect(b.partidas.reduce((t, x) => t + x.subtotal, 0)).toBeCloseTo(b.subtotal, 2);
    expect(b.subtotal + b.iva).toBeCloseTo(b.total, 2);
  });

  it('totalarticulos es la suma de las cantidades de todas las partidas', async () => {
    const s = await sale(3);
    const stored = (await repos.sale.byId('bdc', s.id))!;
    const two = { ...stored, lines: [{ ...stored.lines[0], qty: 10 }, { ...stored.lines[0], productId: 'b2', qty: 5 }] };
    expect(ventaBody(two, { ...ctx, cajero: 'Ana', kofu: 'JCR' }).totalarticulos).toBe(15);
    expect(ventaBody(stored, { ...ctx, cajero: 'Ana', kofu: 'JCR' }).totalarticulos).toBe(3);
  });

  it('esdo es C; espgdo es C solo si los pagos cubren el total; vaabdo es lo abonado (sin cambio)', async () => {
    const s = await sale(2); // total 298, pago 400 en efectivo, cambio 102
    const stored = (await repos.sale.byId('bdc', s.id))!;
    const c = { ...ctx, cajero: 'Ana', kofu: 'JCR' };
    expect(ventaBody(stored, c)).toMatchObject({ esdo: 'C', espgdo: 'C', vaabdo: 298 });
    const mixto = { ...stored, change: 0, payments: [{ method: 'cash' as const, amount: 10000 }, { method: 'card' as const, amount: 19800 }] };
    expect(ventaBody(mixto, c)).toMatchObject({ esdo: 'C', espgdo: 'C', vaabdo: 298 });
    const parcial = { ...stored, change: 0, payments: [{ method: 'cash' as const, amount: 5000 }] };
    expect(ventaBody(parcial, c)).toMatchObject({ esdo: 'C', espgdo: 'P', vaabdo: 50 });
    const credito = { ...stored, change: 0, payments: [] };
    expect(ventaBody(credito, c)).toMatchObject({ esdo: 'C', espgdo: 'P', vaabdo: 0 });
  });

  it('convierte centavos a pesos con IVA incluido, partidas y pagos', async () => {
    const s = await sale(2);
    const b = ventaBody((await repos.sale.byId('bdc', s.id))!, { ...ctx, cajero: 'Ana', kofu: 'JCR' });
    expect(b).toMatchObject({
      folio: s.id, sucursal: '101', bodega: '101', caja: 'C01', modalidad: 'X01', cajero: 'Ana', kofu: 'JCR', tipo: 'CONTADO',
      cliente: { codigo: 'C1010000', nombre: 'Público en general', lven: 'TABPPZ1P' }, total: 298, subtotal: 256.9, iva: 41.1, cambio: 102
    });
    expect(b.partidas).toEqual([{
      nulido: '00001', tipr: 'FPN', codigo: 'b1', descripcion: 'Cámara 29" Presta', cantidad: 2, precio: 149, descuento: 0, porcentajedescuento: 0, importe: 298,
      iva: 41.1, subtotal: 256.9, preciosiniva: 128.4483, unidad1: 'PZ', unidad2: 'PZ', udtrpr: 1, rludpr: 1
    }]);
    expect(b.pagos).toEqual([{ tidp: 'EFE', forma: 'EFECTIVO', monto: 400, importe: 298, cambio: 102 }]);
  });

  it('el pago con tarjeta lleva banco y referencia; el de transferencia solo referencia', async () => {
    setSaleSender(null);
    const card = await completeSale({ ...base, customerId: 'public', lines: [{ productId: 'b1', qty: 1, unitPrice: 14900 }], payments: [{ method: 'card', amount: 14900, bank: 'Santander', reference: ' A123 ' }] });
    const tr = await completeSale({ ...base, customerId: 'public', lines: [{ productId: 'b1', qty: 1, unitPrice: 14900 }], payments: [{ method: 'transfer', amount: 14900, reference: 'CR-9' }] });
    setSaleSender(sender());
    if (!card.ok || !tr.ok) throw new Error('venta');
    const bc = ventaBody((await repos.sale.byId('bdc', card.sale.id))!, { ...ctx, cajero: 'Ana', kofu: 'JCR' });
    const bt = ventaBody((await repos.sale.byId('bdc', tr.sale.id))!, { ...ctx, cajero: 'Ana', kofu: 'JCR' });
    expect(bc.pagos).toEqual([{ tidp: 'TAR', forma: 'TARJETA', monto: 149, importe: 149, cambio: 0, banco: 'Santander', referencia: 'A123' }]);
    expect(bt.pagos).toEqual([{ tidp: 'TRA', forma: 'TRANSFERENCIA', monto: 149, importe: 149, cambio: 0, referencia: 'CR-9' }]);
  });

  it('una venta a crédito se manda como CREDITO con su vencimiento', async () => {
    setSaleSender(null); // sin envío automático de fondo que se cuele en otras pruebas
    const r = await sellOnCredit({ ...base, customerId: 'c2', lines: [{ productId: 'b1', qty: 1, unitPrice: 14900 }] });
    setSaleSender(sender());
    if (!r.ok) throw new Error(r.reason);
    const b = ventaBody(r.sale, { ...ctx, cajero: 'Ana', kofu: 'JCR' });
    expect(b).toMatchObject({ tipo: 'CREDITO', tipodoc: 'CREDITO', cliente: { codigo: 'c2' }, pagos: [] });
    expect(b.vencimiento).toBeTruthy();
    expect(b.diasvencimiento).toBeGreaterThan(0);
    expect(b.cliente.lven).toBe('');
  });
});

describe('apartado', () => {
  it('se graba como venta APARTADO (mismo endpoint) con el anticipo como su pago', async () => {
    setSaleSender(null);
    const r = await createLayaway({ ...base, customerId: 'c3', lines: [{ productId: 'b1', qty: 2, unitPrice: 14900 }], deposit: 6000, method: 'cash' });
    if (!r.ok) throw new Error(r.reason);
    const rows = await db.outbox.toArray();
    expect(rows.filter((x) => x.type === 'sale')).toHaveLength(1);
    expect(rows.find((x) => x.type === 'sale')).toMatchObject({ idempotencyKey: `sale:bdc:${r.layaway.id}`, payload: { saleId: r.layaway.id } });
    const b = ventaBody((await repos.sale.byId('bdc', r.layaway.id))!, { ...ctx, cajero: 'Ana', kofu: 'JCR' });
    expect(b).toMatchObject({ folio: r.layaway.id, tipo: 'APARTADO', tipodoc: 'APARTADO', total: 298, cliente: { codigo: 'c3' }, pagos: [{ tidp: 'EFE', forma: 'EFECTIVO', monto: 60, importe: 60, cambio: 0 }] });
    expect(JSON.stringify(b.pagos)).not.toContain('CREDITO');
    expect(b.vencimiento).toBe(r.layaway.dueDate);
    expect(b.diasvencimiento).toBe(90);
    // Con enviadores reales la venta del apartado se envía primero y luego el anticipo.
    const order: string[] = [];
    crearVenta.mockImplementation(async (body: { folio: string }) => { order.push('venta:' + body.folio); return { duplicate: false }; });
    setSaleSender(sender());
    setPaymentSender(createPaymentSender({ crearPago: async (body) => { order.push('pago:' + body.folio); return { duplicate: false }; }, context: () => ctx }));
    expect(rows.some((x) => x.type === 'payment')).toBe(false); // el anticipo viaja dentro de la venta, no en /pagos/
    await drain({ force: true });
    setPaymentSender(null);
    expect(order).toEqual([`venta:${r.layaway.id}`]);
  });
});

describe('envío de ventas desde la outbox', () => {
  it('éxito: queda enviada con la Idempotency-Key estable y el cajero que vendió', async () => {
    const s = await sale();
    crearVenta.mockResolvedValue({ duplicate: false, serverFolio: 'SRV-1' });
    const r = await drain();
    expect(r.ok).toHaveLength(1);
    expect(crearVenta).toHaveBeenCalledWith(expect.objectContaining({ folio: s.id, cajero: 'Ana Martínez', kofu: 'JCR' }), `sale:bdc:${s.id}`);
    expect(await db.outbox.toArray()).toMatchObject([{ status: 'done', serverRef: 'SRV-1', attempts: 1 }]);
  });

  it('el nudo que devuelve el servidor se guarda en la venta y es el folio que se imprime', async () => {
    const s = await sale();
    crearVenta.mockResolvedValue({ duplicate: false, serverFolio: s.id, serverId: 77, nudo: '0000316174' });
    expect(await printableFolio('bdc', s.id)).toEqual({ folio: '0000316174', fromServer: true });
    expect(await repos.sale.byId('bdc', s.id)).toMatchObject({ nudo: '0000316174', idmaeedo: 77 });
    expect((await db.outbox.toArray())[0]).toMatchObject({ status: 'done', serverRef: '0000316174' });
  });

  it('sin nudo, sin conexión o con el servidor caído se imprime el folio local y la venta sigue en cola', async () => {
    const s1 = await sale();
    crearVenta.mockResolvedValue({ duplicate: false });
    expect(await printableFolio('bdc', s1.id)).toEqual({ folio: s1.id, fromServer: false });
    const s2 = await sale();
    crearVenta.mockRejectedValue(new ApiError('network', 'x'));
    expect(await printableFolio('bdc', s2.id)).toEqual({ folio: s2.id, fromServer: false });
    expect(crearVenta).toHaveBeenCalledTimes(2); // un solo intento por venta: no se queda esperando
    useConnection.getState().setOnline(false);
    expect(await printableFolio('bdc', s2.id)).toEqual({ folio: s2.id, fromServer: false });
    expect(crearVenta).toHaveBeenCalledTimes(2);
    expect((await db.outbox.toArray()).find((r) => r.idempotencyKey === `sale:bdc:${s2.id}`)?.status).toBe('pending');
  });

  it('si el servidor tarda más de la espera, se imprime con el folio local', async () => {
    const s = await sale();
    crearVenta.mockImplementation(() => new Promise((res) => setTimeout(() => res({ duplicate: false, nudo: '9' }), 200)));
    expect(await printableFolio('bdc', s.id, 20)).toEqual({ folio: s.id, fromServer: false });
    await drain(); // deja terminar el envío en curso
  });

  it('red o servidor caído: sigue pendiente, corta la corrida y conserva el orden', async () => {
    await sale(); await sale();
    crearVenta.mockRejectedValue(new ApiError('network', 'Sin conexión con el servidor.'));
    const r = await drain();
    expect(r.stalled).toBe('network');
    expect(crearVenta).toHaveBeenCalledTimes(1); // no se adelanta la segunda venta
    const rows = await db.outbox.toArray();
    expect(rows.every((x) => x.status === 'pending')).toBe(true);
    expect(rows.find((x) => x.attempts)?.lastError).toContain('Sin conexión');
  });

  it('respeta la espera entre reintentos salvo sincronización manual', async () => {
    await sale();
    crearVenta.mockRejectedValue(new ApiError('network', 'x'));
    await drain();
    crearVenta.mockResolvedValue({ duplicate: false });
    expect((await drain()).ok).toHaveLength(0); // aún en espera
    expect((await drain({ force: true })).ok).toHaveLength(1);
  });

  it('un duplicado en el servidor cuenta como enviada (reenvío seguro)', async () => {
    await sale();
    crearVenta.mockResolvedValue({ duplicate: true });
    expect((await drain()).ok).toHaveLength(1);
    expect((await db.outbox.toArray())[0].serverRef).toBe('duplicado');
  });

  it('un rechazo de negocio queda visible con el mensaje y se puede reintentar', async () => {
    await sale();
    crearVenta.mockRejectedValue(new ApiError('rejected', 'x', 409, { code: 'STOCK', message: 'Sin existencias', action: 'Ajusta' }));
    const r = await drain();
    expect(r.rejected[0].rejection.message).toBe('Sin existencias');
    const row = (await db.outbox.toArray())[0];
    expect(row.status).toBe('rejected');
    setSaleSender(null); // retry programa un envío de fondo que se colaría en la prueba siguiente
    await retry(row.id);
    setSaleSender(sender());
    expect((await db.outbox.get(row.id))!.status).toBe('pending');
  });

  it('un 4xx sin código se rechaza como inválida (no se reintenta para siempre) y no se pierde', async () => {
    await sale();
    crearVenta.mockRejectedValue(new ApiError('client', 'x', 400, undefined, 'Invalid column name'));
    const r = await drain();
    expect(r.rejected[0].rejection.code).toBe('INVALID');
    expect(r.rejected[0].rejection.message).toContain('Invalid column name');
    expect(await db.sales.count()).toBeGreaterThan(0);
  });

  it('5xx repetido pasa a rechazada tras el máximo de intentos, nunca se descarta', async () => {
    await sale();
    crearVenta.mockRejectedValue(new ApiError('server', 'x', 500, undefined, 'Error al Guardar Documento'));
    for (let i = 0; i < MAX_SERVER_ATTEMPTS - 1; i++) expect((await drain({ force: true })).stalled).toBe('server');
    const r = await drain({ force: true });
    expect(r.rejected[0].rejection.code).toBe('SERVER');
    expect((await db.outbox.toArray())[0]).toMatchObject({ status: 'rejected', attempts: MAX_SERVER_ATTEMPTS, lastError: expect.stringContaining('Error al Guardar') });
  });

  it('sesión vencida detiene el envío sin perder nada', async () => {
    await sale();
    crearVenta.mockRejectedValue(new ApiError('unauthorized', 'x', 401));
    const r = await drain();
    expect(r.stalled).toBe('unauthorized');
    expect((await db.outbox.toArray())[0]).toMatchObject({ status: 'pending', lastError: expect.stringContaining('Sesión vencida') });
  });

  it('sin conexión no envía; las filas de facturación no se postean como venta', async () => {
    await sale();
    await enqueue({ type: 'sale', companyId: 'bdc', payload: { invoiceId: 'F-1', saleId: 'T-1' }, idempotencyKey: 'inv-1' });
    crearVenta.mockResolvedValue({ duplicate: false });
    useConnection.getState().setOnline(false);
    expect((await drain()).ok).toHaveLength(0);
    expect(crearVenta).not.toHaveBeenCalled();
    useConnection.getState().setOnline(true);
    await drain();
    expect(crearVenta).toHaveBeenCalledTimes(1); // solo la venta, no la fila de factura
  });

  it('dos corridas simultáneas no envían la misma venta dos veces', async () => {
    await sale();
    crearVenta.mockImplementation(() => new Promise((res) => setTimeout(() => res({ duplicate: false }), 30)));
    await Promise.all([drain(), drain()]);
    expect(crearVenta).toHaveBeenCalledTimes(1);
  });
});

describe('crearVenta (cliente HTTP)', () => {
  const body = { folio: 'T-1' } as never;
  function api(handler: (cfg: { url?: string; headers: Record<string, unknown>; data: unknown }) => { status: number; data: unknown }) {
    const adapter: AxiosAdapter = async (config) => {
      const r = handler({ url: config.url, headers: Object.fromEntries(Object.entries(config.headers.toJSON() as Record<string, unknown>)), data: config.data });
      const res = { data: r.data, status: r.status, statusText: '', headers: {}, config };
      if (r.status >= 400) throw Object.assign(new Error('x'), { isAxiosError: true, response: res, config });
      return res;
    };
    return createPosnbr(createApiClient({ baseURL: 'http://x/api/posnbr', adapter }));
  }

  it('envía a /ventas/ con la Idempotency-Key y devuelve el folio del servidor', async () => {
    let seen: { url?: string; headers: Record<string, unknown> } | undefined;
    const a = api((c) => { seen = c; return { status: 200, data: { success: true, folio: 'S-9' } }; });
    expect(await a.crearVenta(body, 'sale:bdc:T-1')).toEqual({ duplicate: false, serverFolio: 'S-9' });
    expect(seen?.url).toBe('/ventas/');
    expect(seen?.headers['Idempotency-Key']).toBe('sale:bdc:T-1');
  });

  it('devuelve el nudo de la respuesta, en la raíz o dentro de un objeto, sin importar mayúsculas', async () => {
    expect(await api(() => ({ status: 200, data: { success: true, folio: 'S-9', nudo: '0000316174' } })).crearVenta(body, 'k')).toMatchObject({ serverFolio: 'S-9', nudo: '0000316174' });
    expect(await api(() => ({ status: 200, data: { success: true, data: { NUDO: 316175 } } })).crearVenta(body, 'k')).toMatchObject({ nudo: '316175' });
    expect(await api(() => ({ status: 200, data: { success: true, documento: [{ nudo: ' 0000316176 ' }] } })).crearVenta(body, 'k')).toMatchObject({ nudo: '0000316176' });
    expect((await api(() => ({ status: 200, data: { success: true, nudo: '' } })).crearVenta(body, 'k')).nudo).toBeUndefined();
  });

  it('409 y «ya existe» son duplicado; success:false es error con el mensaje del servidor; 500 es server', async () => {
    expect(await api(() => ({ status: 409, data: { message: 'x' } })).crearVenta(body, 'k')).toEqual({ duplicate: true });
    expect(await api(() => ({ status: 200, data: { success: false, message: 'El folio ya existe' } })).crearVenta(body, 'k')).toEqual({ duplicate: true });
    await expect(api(() => ({ status: 200, data: { success: false, message: 'Stock', error: 'bad' } })).crearVenta(body, 'k')).rejects.toMatchObject({ kind: 'client', detail: 'Stock — bad' });
    await expect(api(() => ({ status: 500, data: { message: 'Error al Guardar Documento', error: "Invalid column name 'x'." } })).crearVenta(body, 'k')).rejects.toMatchObject({ kind: 'server', detail: expect.stringContaining('Invalid column') });
  });
});
