import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Posnbr, RawProducto } from '../api/posnbr';
import { ApiError } from '../api/errors';
import { db } from './db';
import { syncCatalog } from './catalogSync';
import { productRepo, clearProductIndex } from './repositories/product.repo';

const prod = (codigo: string, existencia: number, publico = 10): RawProducto => ({
  codigo: codigo.padEnd(13), descripcion: `ART ${codigo}`, publico, mayoreo: publico, familia: 'REF ', existencia,
  codigosat: '', unidadsat: '', img: '', rludpr: 1, ud01pr: 'PZ', ud02pr: 'PZ'
});

const prod2 = (id: string) => ({
  id, companyId: 'bdc', name: id, nameNorm: id.toLowerCase(), sku: id, price: 100, family: 'X',
  stock: { principal: 1, alterno: 0 }, min: 1, icon: 'box'
});

function fake(products: RawProducto[], fail = false): Pick<Posnbr, 'productosTodos' | 'categorias'> {
  return {
    categorias: async () => { if (fail) throw new ApiError('network', 'x'); return [{ codigo: 'REF', descripcion: 'REFACCIONES' }]; },
    productosTodos: async () => products
  };
}

describe('syncCatalog', () => {
  beforeEach(async () => { await db.products.clear(); clearProductIndex(); });

  it('guarda los productos del backend en Dexie y la búsqueda local los encuentra', async () => {
    const r = await syncCatalog(fake([prod('A1', 5), prod('A2', 0)]), { companyId: 'bdc', branch: 'principal', kosu: '100', kobo: '100' });
    expect(r).toEqual({ ok: true, count: 2 });
    const found = await productRepo.search('bdc', 'art a1');
    expect(found[0]).toMatchObject({ id: 'A1', family: 'REFACCIONES', price: 1000 });
    expect(found[0].stock.principal).toBe(5);
  });

  it('actualiza precio y existencia de la sucursal sin borrar la existencia de la otra', async () => {
    await syncCatalog(fake([prod('A1', 5)]), { companyId: 'bdc', branch: 'principal', kosu: '100', kobo: '100' });
    await syncCatalog(fake([prod('A1', 9, 20)]), { companyId: 'bdc', branch: 'alterno', kosu: '101', kobo: '101' });
    const p = await productRepo.byId('bdc', 'A1');
    expect(p?.stock).toMatchObject({ principal: 5, alterno: 9 });
    expect(p?.price).toBe(2000);
  });

  it('guarda las categorías del backend y families() las devuelve aunque no tengan productos', async () => {
    await db.categories.clear();
    await syncCatalog(fake([prod('A1', 1)]), { companyId: 'bdc', branch: 'principal', kosu: '100', kobo: '100' });
    expect(await productRepo.families('bdc')).toEqual(['REFACCIONES']);
    expect(await db.categories.where('companyId').equals('rlr').count()).toBe(0);
  });

  it('no toca productos de otra empresa', async () => {
    await syncCatalog(fake([prod('A1', 1)]), { companyId: 'rlr', branch: 'principal', kosu: '100', kobo: '100' });
    await syncCatalog(fake([prod('B1', 1)]), { companyId: 'bdc', branch: 'principal', kosu: '100', kobo: '100' });
    expect((await db.products.where('companyId').equals('rlr').count())).toBe(1);
    expect(await productRepo.byId('bdc', 'A1')).toBeUndefined();
  });

  it('reemplaza los productos de prueba de la empresa y conserva min/icon de los que coinciden', async () => {
    await db.products.bulkPut([
      { ...(prod2('MOCK-1')) },
      { ...(prod2('A1')), min: 7, icon: 'tool' }
    ] as never);
    await syncCatalog(fake([prod('A1', 5)]), { companyId: 'bdc', branch: 'principal', kosu: '100', kobo: '100' });
    expect(await productRepo.byId('bdc', 'MOCK-1')).toBeUndefined();
    expect(await productRepo.byId('bdc', 'A1')).toMatchObject({ min: 7, icon: 'tool' });
  });

  it('si el backend falla conserva el catálogo local y reporta el error', async () => {
    await syncCatalog(fake([prod('A1', 5)]), { companyId: 'bdc', branch: 'principal', kosu: '100', kobo: '100' });
    const r = await syncCatalog(fake([], true), { companyId: 'bdc', branch: 'principal', kosu: '100', kobo: '100' });
    expect(r).toMatchObject({ ok: false, error: { kind: 'network' } });
    expect(await productRepo.byId('bdc', 'A1')).toBeDefined();
  });
});
