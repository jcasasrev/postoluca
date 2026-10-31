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

export const productRepo: ProductRepository = {
  async search(companyId, query, family) {
    const tokens = norm(query).split(/\s+/).filter(Boolean);
    const rows = await db.products.where('companyId').equals(companyId).toArray();
    return rows.filter((p) => {
      if (family && family !== 'Todas' && p.family !== family) return false;
      const haystack = `${p.nameNorm} ${norm(p.techCode ?? '')}`;
      return tokens.every((t) => haystack.includes(t));
    });
  },
  byId: (companyId, id) => db.products.get([companyId, id]),
  list: (companyId) => db.products.where('companyId').equals(companyId).toArray(),
  async families(companyId) {
    const rows = await db.products.where('companyId').equals(companyId).toArray();
    return [...new Set(rows.map((p) => p.family))];
  },
  async adjustStock(companyId, warehouse, id, delta) {
    await db.transaction('rw', db.products, async () => {
      const p = await db.products.get([companyId, id]);
      if (!p || p.service) return;
      p.stock[warehouse] = Math.max(0, p.stock[warehouse] + delta);
      await db.products.put(p);
    });
  }
};
