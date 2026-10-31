import { beforeAll, describe, expect, it } from 'vitest';
import { db } from '../db';
import { seedIfEmpty } from '../seed';
import { norm } from '../seed/helpers';
import { repos } from './index';
import type { ProductRecord } from '../types';

beforeAll(async () => {
  await seedIfEmpty();
});

describe('ProductRepository', () => {
  it('search normaliza acentos y mayúsculas', async () => {
    const r = await repos.product.search('bdc', 'camara');
    expect(r.map((p) => p.name)).toContain('Cámara 29" Presta');
  });

  it('search no mezcla empresas', async () => {
    const r = await repos.product.search('rlr', 'camara');
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((p) => p.companyId === 'rlr')).toBe(true);
    expect(r.map((p) => p.id)).not.toContain('b1');
  });

  it('search filtra por familia y por SKU', async () => {
    const byFamily = await repos.product.search('bdc', '', 'Servicios');
    expect(byFamily.map((p) => p.id)).toEqual(['b3']);
    const bySku = await repos.product.search('bdc', 'CAD-SH10');
    expect(bySku.map((p) => p.id)).toEqual(['b2']);
  });

  it('search sin coincidencias devuelve arreglo vacío', async () => {
    expect(await repos.product.search('bdc', 'zzzxxx')).toEqual([]);
  });

  it('adjustStock modifica solo el almacén indicado', async () => {
    await repos.product.adjustStock('bdc', 'principal', 'b1', -3);
    const p = await repos.product.byId('bdc', 'b1');
    expect(p?.stock.principal).toBe(35);
    expect(p?.stock.alterno).toBe(22);
  });

  it('búsqueda sobre 5000 productos tarda menos de 200 ms', async () => {
    const bulk: ProductRecord[] = Array.from({ length: 5000 }, (_, i) => ({
      id: `x${i}`, companyId: 'perf', sku: `SKU-${i}`, name: `Artículo de prueba ${i}`, family: 'Refacciones',
      price: 1000, nameNorm: norm(`Artículo de prueba ${i} SKU-${i}`), stock: { principal: 1, alterno: 0, transit: 0 },
      min: 1, icon: 'p-tool'
    }));
    await db.products.bulkPut(bulk);
    await repos.product.search('perf', 'x'); // calienta el índice local (carga única)
    const t0 = performance.now();
    const r = await repos.product.search('perf', 'prueba 4999');
    const ms = performance.now() - t0;
    expect(r.map((p) => p.id)).toContain('x4999');
    expect(ms).toBeLessThan(200);
  });
});

describe('FolioRepository', () => {
  it('next es monótono por empresa y sucursal con su serie', async () => {
    expect(await repos.folio.next('bdc', 'principal', 'sale')).toBe('T-001284');
    expect(await repos.folio.next('bdc', 'principal', 'sale')).toBe('T-001285');
    expect(await repos.folio.next('rlr', 'principal', 'sale')).toBe('B-000412');
    expect(await repos.folio.next('bdc', 'principal', 'invoice')).toBe('A-000482');
  });
});

describe('FolioRepository.peek', () => {
  it('peek muestra el siguiente folio sin consumirlo', async () => {
    const a = await repos.folio.peek('rlr', 'alterno', 'sale');
    const b = await repos.folio.peek('rlr', 'alterno', 'sale');
    expect(a).toBe(b);
    expect(await repos.folio.next('rlr', 'alterno', 'sale')).toBe(a);
  });
});

describe('seedIfEmpty', () => {
  it('es idempotente', async () => {
    const before = await db.products.count();
    await seedIfEmpty();
    expect(await db.products.count()).toBe(before);
  });
});
