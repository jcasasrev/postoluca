import { db } from '../db';
import { norm } from '../seed/helpers';
import type { ProductRecord, Warehouse } from '../types';

export interface ProductRepository {
  search(companyId: string, query: string, family?: string): Promise<ProductRecord[]>;
  byId(companyId: string, id: string): Promise<ProductRecord | undefined>;
  list(companyId: string): Promise<ProductRecord[]>;
  families(companyId: string): Promise<string[]>;
  adjustStock(companyId: string, warehouse: Warehouse, id: string, delta: number): Promise<void>;
}

/** Índice local en memoria por empresa (AGENTS.md §18.1: búsqueda < 200 ms con ~5000 artículos). */
const index = new Map<string, ProductRecord[]>();

export function clearProductIndex(): void {
  index.clear();
}

async function loadIndex(companyId: string): Promise<ProductRecord[]> {
  let rows = index.get(companyId);
  if (!rows) {
    rows = (await db.products.where('companyId').equals(companyId).toArray())
      .sort((a, b) => a.id.localeCompare(b.id, 'es', { numeric: true })); // orden natural del catálogo: b1, b2, … b10
    index.set(companyId, rows);
  }
  return rows;
}

export const productRepo: ProductRepository = {
  async search(companyId, query, family) {
    const tokens = norm(query).split(/\s+/).filter(Boolean);
    const rows = await loadIndex(companyId);
    return rows.filter((p) => {
      if (family && family !== 'Todas' && p.family !== family) return false;
      const haystack = `${p.nameNorm} ${norm(p.techCode ?? '')}`;
      return tokens.every((t) => haystack.includes(t));
    });
  },
  async byId(companyId, id) {
    return (await loadIndex(companyId)).find((p) => p.id === id);
  },
  list: loadIndex,
  async families(companyId) {
    const cats = (await db.categories.where('companyId').equals(companyId).toArray())
      .map((c) => c.name).sort((a, b) => a.localeCompare(b, 'es'));
    const used = (await loadIndex(companyId)).map((p) => p.family);
    return [...new Set([...cats, ...used])]; // categorías del backend + cualquier familia en uso
  },
  async adjustStock(companyId, warehouse, id, delta) {
    await db.transaction('rw', db.products, async () => {
      const p = await db.products.get([companyId, id]);
      if (!p || p.service) return;
      p.stock[warehouse] = Math.max(0, p.stock[warehouse] + delta);
      await db.products.put(p);
    });
    index.delete(companyId);
  }
};
