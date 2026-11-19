import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AxiosAdapter } from 'axios';
import { createApiClient } from '../api/client';
import { ApiError } from '../api/errors';
import { createPosnbr } from '../api/posnbr';
import { folio10, mapPendiente, mapPendienteLinea, pendienteBody } from '../api/pendientes';
import { db } from './db';
import { repos } from './repositories';
import { seedIfEmpty } from './seed';
import { useConnection } from '../stores/connection';

// El servicio consulta `API_MODE` y `posnbr` con import diferido: se simulan para probar el modo api.
const posnbrMock = vi.hoisted(() => ({ ventasPendientes: vi.fn(), detallePendiente: vi.fn(), guardarPendiente: vi.fn() }));
const modeMock = vi.hoisted(() => ({ mode: 'api' as 'api' | 'mock' }));
vi.mock('../api', () => ({
  get API_MODE() { return modeMock.mode; },
  posnbr: posnbrMock,
  catalogSource: () => ({ companyId: 'bdc', kosu: '101', kobo: '101' })
}));

import { countPending, listPending, parkPending, recoverPending } from './pendingSales';

const line = { productId: 'b1', qty: 2, unitPrice: 14900 };

beforeAll(async () => { await seedIfEmpty(); });
beforeEach(async () => {
  await db.pendingSales.clear();
  modeMock.mode = 'api';
  Object.values(posnbrMock).forEach((m) => m.mockReset());
  useConnection.getState().setOnline(true);
});
afterEach(() => { modeMock.mode = 'api'; });

describe('mapeo de los endpoints', () => {
  it('listado: toma los campos por alias, convierte pesos a centavos y descarta filas sin IDMAEEDO', () => {
    expect(mapPendiente({ IDMAEEDO: 1323775, NumDocumento: '0000316173', Entidad: 'C50709       ', Importe: 591.37, FechaEmsion: '2026-11-17T00:00:00.000Z' }))
      .toEqual({ idmaeedo: 1323775, folio: '0000316173', customerId: 'C50709', customerName: '', createdAt: '2026-11-17T00:00:00.000Z', total: 59137, itemCount: 0 });
    expect(mapPendiente({ IDMAEEDO: 1, NumDocumento: 'x', Entidad: '             ' })).toMatchObject({ customerId: '' });
    expect(mapPendiente({ NUDO: 'x' })).toBeNull();
    expect(mapPendiente({ idmaeedo: 7 })).toMatchObject({ idmaeedo: 7, folio: '7', total: 0 });
  });

  it('detalle: descarta partidas sin código o cantidad', () => {
    expect(mapPendienteLinea({ IDMAEEDO: 1, NumeroPartida: '00001', CodigoProducto: 'ABRA01 ', NombreProducto: 'ABRAZADERA   ', Cantidad: 2, PrecioSinIVA: 12.5, Total: 29, Unidad: 'PZ' })).toEqual({ code: 'ABRA01', name: 'ABRAZADERA', qty: 2, price: 1250, nulido: '00001' });
    expect(mapPendienteLinea({ NULIDO: '00003', CodigoProducto: 'A', Cantidad: 1 })).toMatchObject({ nulido: '00003' });
    expect(mapPendienteLinea({ CodigoProducto: 'A', Cantidad: 1 })).toMatchObject({ nulido: '' });
    expect(mapPendienteLinea({ CodigoProducto: '', Cantidad: 1 })).toBeNull();
    expect(mapPendienteLinea({ CodigoProducto: 'A', Cantidad: 0 })).toBeNull();
  });

  it('cuerpo de guardado: como la venta pero PENDIENTE, sin pagos ni cambio y con código interno de público', () => {
    const b = pendienteBody({
      folio: '0000000007', companyId: 'bdc', branch: 'principal', createdAt: '2026-11-17T10:00:00.000Z', shiftNumber: 4, customerId: 'public', customerName: 'Público en general', rfc: '',
      lines: [{ productId: 'b1', name: 'Bici', sku: 'b1', qty: 2, unitPrice: 14900, unit1: 'PZ', unit2: 'PZ', rludpr: 1 }]
    }, { kosu: '101', kobo: '101', caja: 'C01', modalidad: 'X01', cajero: 'Ana', kofu: 'JCR' });
    expect(b).toMatchObject({ folio: '0000000007', tipo: 'PENDIENTE', tipodoc: 'PENDIENTE', cliente: { codigo: 'C1010000' }, total: 298, turno: 4 });
    expect(b).not.toHaveProperty('pagos');
    expect(b).not.toHaveProperty('referencia');
    expect(b).not.toHaveProperty('cambio');
    expect(b.partidas).toHaveLength(1);
  });

  it('cada partida lleva nulido: consecutivo de captura de 5 dígitos en texto', () => {
    const line = (id: string) => ({ productId: id, name: id, sku: id, qty: 1, unitPrice: 1000 });
    const b = pendienteBody({
      folio: '0000000008', companyId: 'bdc', branch: 'principal', createdAt: '2026-11-17T10:00:00.000Z', shiftNumber: 4, customerId: 'public', customerName: 'Público en general', rfc: '',
      lines: [line('a'), line('b'), line('c')]
    }, { kosu: '101', kobo: '101', caja: 'C01', modalidad: 'X01', cajero: 'Ana', kofu: 'JCR' });
    expect(b.diasvencimiento).toBe(0);
    expect(b.partidas.every((p) => p.tipr === 'FPN')).toBe(true);
    expect(b.cliente.lven).toBe('TABPPZ1P');
    expect(b.partidas.map((p) => p.nulido)).toEqual(['00001', '00002', '00003']);
  });
});

describe('folio de 10 dígitos', () => {
  it('rellena con ceros a la izquierda y respeta lo que ya trae 10 dígitos o no es numérico', () => {
    expect(folio10('316173')).toBe('0000316173');
    expect(folio10(' 0000316173 ')).toBe('0000316173');
    expect(folio10('X01V1')).toBe('X01V1');
  });
});

describe('cliente HTTP', () => {
  function api(handler: (url?: string) => unknown) {
    const adapter: AxiosAdapter = async (config) => ({ data: handler(config.url), status: 200, statusText: '', headers: {}, config });
    return createPosnbr(createApiClient({ baseURL: 'http://x/api/posnbr', adapter }));
  }

  it('lee /ventas-pendientes/:sucursal y /detalle-kasiedo/:idmaeedo (respuesta real: kasiedo / detalleKasiedo)', async () => {
    const urls: Array<string | undefined> = [];
    const a = api((u) => { urls.push(u); return u?.startsWith('/ventas-pendientes') ? { success: true, kasiedo: [{ IDMAEEDO: 9, NumDocumento: 'N1' }] } : { success: true, detalleKasiedo: [{ CodigoProducto: 'A', Cantidad: 1 }] }; });
    expect(await a.ventasPendientes('101')).toMatchObject([{ idmaeedo: 9, folio: 'N1' }]);
    expect(await a.detallePendiente(9)).toMatchObject([{ code: 'A', qty: 1 }]);
    expect(urls).toEqual(['/ventas-pendientes/101', '/detalle-kasiedo/9']);
  });

  it('el detalle se devuelve en orden de captura (NULIDO)', async () => {
    const a = api(() => ({ success: true, detalleKasiedo: [{ CodigoProducto: 'B', Cantidad: 1, NULIDO: '00002' }, { CodigoProducto: 'A', Cantidad: 1, NULIDO: '00001' }] }));
    expect((await a.detallePendiente(1)).map((l) => l.code)).toEqual(['A', 'B']);
  });

  it('una respuesta sin arreglo es un error', async () => {
    await expect(api(() => ({ success: true })).ventasPendientes('101')).rejects.toBeInstanceOf(ApiError);
  });
});

describe('servicio de ventas pendientes (modo api)', () => {
  it('guardar: envía a /kassido/ con Idempotency-Key estable y no deja copia local', async () => {
    posnbrMock.guardarPendiente.mockResolvedValue({ duplicate: false, serverFolio: '316173' });
    const r = await parkPending('bdc', 'principal', [line], 'public');
    expect(r).toEqual({ id: '0000316173', remote: true }); // si el servidor responde otro folio de 10 dígitos, se muestra ese
    const [body, key] = posnbrMock.guardarPendiente.mock.calls[0];
    expect(body).toMatchObject({ tipodoc: 'PENDIENTE', cliente: { codigo: 'C1010000' }, folio: expect.stringMatching(/^\d{10}$/) }); // el folio de 10 dígitos lo genera el POS
    expect(body).not.toHaveProperty('referencia');
    expect(key).toBe(`pending:bdc:${body.folio}`);
    expect(await repos.pendingSale.list('bdc')).toHaveLength(0);
  });

  it('guardar sin red o con error del servidor queda local y se reintenta al listar', async () => {
    posnbrMock.guardarPendiente.mockRejectedValueOnce(new ApiError('network', 'x'));
    const r = await parkPending('bdc', 'principal', [line], 'public');
    expect(r.remote).toBe(false);
    expect(await repos.pendingSale.list('bdc')).toHaveLength(1);

    posnbrMock.guardarPendiente.mockResolvedValue({ duplicate: false });
    posnbrMock.ventasPendientes.mockResolvedValue([]);
    const l = await listPending('bdc', 'principal');
    expect(posnbrMock.guardarPendiente).toHaveBeenCalledTimes(2);
    expect(l.items).toHaveLength(0);
    expect(await repos.pendingSale.list('bdc')).toHaveLength(0);
  });

  it('un rechazo del servidor se lanza y no se guarda en silencio', async () => {
    posnbrMock.guardarPendiente.mockRejectedValue(new ApiError('client', 'x', 400, undefined, 'Cliente inválido'));
    await expect(parkPending('bdc', 'principal', [line], 'public')).rejects.toMatchObject({ detail: 'Cliente inválido' });
    expect(await repos.pendingSale.list('bdc')).toHaveLength(0);
  });

  it('listar: trae las del servidor con cliente público normalizado; sin conexión muestra solo las locales', async () => {
    posnbrMock.ventasPendientes.mockResolvedValue([
      { idmaeedo: 5, folio: 'N5', customerId: 'C1010000', customerName: 'PUBLICO', createdAt: '2026-11-17', total: 29800, itemCount: 2 }
    ]);
    const l = await listPending('bdc', 'principal');
    expect(l).toMatchObject({ offline: false, items: [{ source: 'server', idmaeedo: 5, customerId: 'public', total: 29800 }] });
    expect(await countPending('bdc', 'principal')).toBe(1);

    useConnection.getState().setOnline(false);
    expect(await listPending('bdc', 'principal')).toEqual({ items: [], offline: true });
    useConnection.getState().setOnline(true);
    posnbrMock.ventasPendientes.mockRejectedValue(new ApiError('network', 'x'));
    expect((await listPending('bdc', 'principal')).offline).toBe(true);
  });

  it('recuperar: arma las partidas con el catálogo local, suma repetidas y cuenta las que faltan', async () => {
    posnbrMock.detallePendiente.mockResolvedValue([
      { code: 'b1', name: 'x', qty: 1, price: 0, nulido: '' }, { code: 'b1', name: 'x', qty: 2, price: 0, nulido: '' }, { code: 'NO-EXISTE', name: 'y', qty: 1, price: 0, nulido: '' }
    ]);
    const product = (await repos.product.byId('bdc', 'b1'))!;
    const r = await recoverPending('bdc', { key: 'server:5', folio: 'N5', source: 'server', idmaeedo: 5, customerId: 'public', customerName: 'x', createdAt: '', total: 0, itemCount: 0 });
    expect(posnbrMock.detallePendiente).toHaveBeenCalledWith(5);
    expect(r).toEqual({ customerId: 'public', lines: [{ productId: 'b1', qty: 3, unitPrice: product.price }], missing: 1, customerMissing: false });
  });

  it('recuperar con un cliente que no está en el catálogo local usa público en general', async () => {
    posnbrMock.detallePendiente.mockResolvedValue([{ code: 'b1', name: 'x', qty: 1, price: 0, nulido: '' }]);
    const r = await recoverPending('bdc', { key: 'server:6', folio: 'N6', source: 'server', idmaeedo: 6, customerId: 'ZZ-NO-EXISTE', customerName: 'x', createdAt: '', total: 0, itemCount: 0 });
    expect(r).toMatchObject({ customerId: 'public', customerMissing: true });
  });
});

describe('folio generado por el POS', () => {
  it('es consecutivo de 10 dígitos, el mismo en el cuerpo, la key y la copia local que se reenvía', async () => {
    posnbrMock.guardarPendiente.mockRejectedValueOnce(new ApiError('network', 'x'));
    const a = await parkPending('bdc', 'principal', [line], 'public');
    const firstBody = posnbrMock.guardarPendiente.mock.calls[0][0];
    expect(a.id).toMatch(/^\d{10}$/);
    expect(firstBody.folio).toBe(a.id);
    expect((await repos.pendingSale.list('bdc')).map((x) => x.id)).toEqual([a.id]);

    posnbrMock.guardarPendiente.mockResolvedValue({ duplicate: false });
    posnbrMock.ventasPendientes.mockResolvedValue([]);
    await listPending('bdc', 'principal'); // reintento: manda el mismo folio y la misma key
    const [body, key] = posnbrMock.guardarPendiente.mock.calls[1];
    expect([body.folio, key]).toEqual([a.id, `pending:bdc:${a.id}`]);

    const b = await parkPending('bdc', 'principal', [line], 'public');
    expect(Number(b.id)).toBe(Number(a.id) + 1);
  });
});

describe('modo mock', () => {
  it('guarda y lista solo en Dexie con folio PV-0001 y nunca llama al servidor', async () => {
    modeMock.mode = 'mock';
    const r = await parkPending('bdc', 'principal', [line], 'public');
    expect(r).toEqual({ id: 'PV-0001', remote: false });
    expect((await listPending('bdc', 'principal')).items).toMatchObject([{ folio: 'PV-0001', source: 'local' }]);
    expect(posnbrMock.guardarPendiente).not.toHaveBeenCalled();
    expect(posnbrMock.ventasPendientes).not.toHaveBeenCalled();
  });
});
