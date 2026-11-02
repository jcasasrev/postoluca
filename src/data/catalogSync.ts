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
 * Solo actualiza lo que el backend devuelve y la existencia de la bodega de esa sucursal; si falla, el catálogo local queda intacto.
 */
export async function syncCatalog(api: Pick<Posnbr, 'productos' | 'categorias'>, t: CatalogTarget): Promise<CatalogResult> {
  try {
    const [categories, rows] = await Promise.all([api.categorias(), api.productos(t.kosu, t.kobo)]);
    const families = new Map(categories.map((c) => [c.codigo.trim(), c.descripcion.trim()]));
    const incoming = rows.map((r) => mapProduct(r, t.companyId, t.branch, families));
    const existing = await db.products.bulkGet(incoming.map((p) => [t.companyId, p.id] as [string, string]));
    const merged: ProductRecord[] = incoming.map((p, i) => {
      const old = existing[i];
      if (!old) return p;
      return { ...old, ...p, min: old.min, icon: old.icon, stock: { ...old.stock, [t.branch]: p.stock[t.branch] } };
    });
    await db.products.bulkPut(merged);
    clearProductIndex();
    return { ok: true, count: merged.length };
  } catch (e) {
    return { ok: false, error: normalizeError(e) };
  }
}
