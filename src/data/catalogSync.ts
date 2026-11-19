import type { Posnbr } from '../api/posnbr';
import { mapProduct } from '../api/posnbr';
import { normalizeError, type ApiError } from '../api/errors';
import { db } from './db';
import { clearProductIndex } from './repositories/product.repo';
import type { BranchKey, ProductRecord } from './types';

export interface CatalogTarget { companyId: string; branch: BranchKey; kosu: string; kobo: string }
export type CatalogResult = { ok: true; count: number } | { ok: false; error: ApiError };

/**
 * Trae el catálogo de una sucursal/bodega del backend y lo guarda en Dexie (caché offline).
 * Reemplaza el catálogo de la empresa por lo que devuelve el backend (conserva min/icon y la existencia de otras sucursales); si falla, el catálogo local queda intacto.
 */
export async function syncCatalog(api: Pick<Posnbr, 'productosTodos' | 'categorias'>, t: CatalogTarget): Promise<CatalogResult> {
  try {
    const [categories, rows] = await Promise.all([api.categorias(), api.productosTodos(t.kosu, t.kobo)]);
    const families = new Map(categories.map((c) => [c.codigo.trim(), c.descripcion.trim()]));
    const incoming = rows.map((r) => mapProduct(r, t.companyId, t.branch, families));
    const existing = await db.products.bulkGet(incoming.map((p) => [t.companyId, p.id] as [string, string]));
    const merged: ProductRecord[] = incoming.map((p, i) => {
      const old = existing[i];
      if (!old) return p;
      return { ...old, ...p, min: old.min, icon: old.icon, stock: { ...old.stock, [t.branch]: p.stock[t.branch] } };
    });
    // El backend es la fuente de verdad: se retiran los productos de la empresa que ya no vienen (p. ej. datos de prueba).
    const keep = new Set(merged.map((p) => p.id));
    const cats = categories.map((c) => ({ companyId: t.companyId, code: c.codigo.trim(), name: c.descripcion.trim() }));
    await db.transaction('rw', db.products, db.categories, async () => {
      await db.categories.where('companyId').equals(t.companyId).delete();
      await db.categories.bulkPut(cats);
      const stale = (await db.products.where('companyId').equals(t.companyId).primaryKeys())
        .filter((k) => !keep.has(k[1]));
      if (stale.length) await db.products.bulkDelete(stale);
      await db.products.bulkPut(merged);
    });
    clearProductIndex();
    return { ok: true, count: merged.length };
  } catch (e) {
    return { ok: false, error: normalizeError(e) };
  }
}
