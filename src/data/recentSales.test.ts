import { beforeEach, describe, expect, it, vi } from 'vitest';
import { seedIfEmpty } from './seed';
import { db } from './db';
import { repos } from './repositories';

const posnbr = vi.hoisted(() => ({ recientes: vi.fn() }));
vi.mock('../api', () => ({ API_MODE: 'api', posnbr, catalogSource: () => ({ kosu: '001', kobo: '001' }), setToken: () => {} }));

import { findRecentSale, listRecentSales, saleForReturn } from './recentSales';

const doc = (o: Record<string, unknown>) => ({ idmaeedo: '1', folio: 'TI0T000001', createdAt: '2026-12-17T11:31:52', customerCode: 'C0010000', seller: 'MCB', lines: [{ code: 'b1', name: 'Cámara', qty: 2 }, { code: 'NOEXISTE', name: 'X', qty: 1 }], pieces: 3, ...o });

beforeEach(async () => {
  await seedIfEmpty();
  await db.sales.clear();
  posnbr.recientes.mockReset();
});

describe('ventas recientes desde /recientes/:sucursal', () => {
  it('lista del servidor con la sucursal; la venta grabada en este equipo se reconoce por su nudo', async () => {
    const b1 = (await repos.product.byId('bdc', 'b1'))!;
    await repos.sale.save({ id: 'X01V000100', nudo: 'TI0T000002', companyId: 'bdc', branch: 'principal', createdAt: '2026-12-17T10:00:00Z', customerId: 'public', customerName: 'Público en general', rfc: '', total: 9999, method: 'card', methodLabel: 'Tarjeta', status: 'Pendiente', shiftNumber: 1, lines: [{ productId: 'b1', name: b1.name, sku: 'b1', qty: 1, price: 9999, returned: 0 }] });
    posnbr.recientes.mockResolvedValue([doc({}), doc({ idmaeedo: '2', folio: 'TI0T000002', pieces: 1 })]);
    const r = await listRecentSales('bdc', 'principal');
    expect(posnbr.recientes).toHaveBeenCalledWith('001');
    expect(r.offline).toBe(false);
    expect(r.items.map((i) => [i.folio, i.customerName, i.total, !!i.local])).toEqual([
      ['TI0T000001', 'Público en general', undefined, false],
      ['TI0T000002', 'Público en general', undefined, true]
    ]);
    // La local conserva sus precios reales.
    expect((await saleForReturn('bdc', 'principal', r.items[1]!)).sale.lines[0]!.price).toBe(9999);
    expect((await findRecentSale('bdc', r.items, 'ti0t000001'))?.folio).toBe('TI0T000001');
  });

  it('la del servidor se arma con el precio del catálogo y omite lo que no está en él', async () => {
    posnbr.recientes.mockResolvedValue([doc({})]);
    const { items } = await listRecentSales('bdc', 'principal');
    const b1 = (await repos.product.byId('bdc', 'b1'))!;
    const r = await saleForReturn('bdc', 'principal', items[0]!);
    expect(r).toMatchObject({ catalogPrice: true, missing: 1 });
    expect(r.sale).toMatchObject({ id: 'TI0T000001', customerId: 'public', total: b1.price * 2, idmaeedo: '1' });
    expect(r.sale.lines).toEqual([expect.objectContaining({ productId: 'b1', qty: 2, price: b1.price, returned: 0 })]);
    expect(await repos.sale.byId('bdc', 'TI0T000001')).toBeUndefined(); // no se guarda en el equipo
  });

  it('si el servidor falla se muestran las ventas de este equipo', async () => {
    posnbr.recientes.mockRejectedValue(new Error('caído'));
    expect(await listRecentSales('bdc', 'principal')).toEqual({ items: [], offline: true });
  });
});
