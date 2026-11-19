import type { Posnbr } from '../api/posnbr';
import { mapCustomer } from '../api/posnbr';
import { normalizeError, type ApiError } from '../api/errors';
import { db } from './db';

export type CustomerResult = { ok: true; count: number } | { ok: false; error: ApiError };

/** Ids que el backend nunca reemplaza: público en general y clientes creados en este dispositivo (`n` + ULID). */
const isLocal = (id: string) => id === 'public' || /^n[0-9A-Z]{6}$/.test(id);

/**
 * Trae los clientes del backend a Dexie (caché offline) y retira los que ya no vienen (p. ej. datos de prueba).
 * Conserva el saldo local de los coincidentes; si falla, la lista local queda intacta.
 */
export async function syncCustomers(api: Pick<Posnbr, 'clientesTodos'>, companyId: string): Promise<CustomerResult> {
  try {
    const incoming = (await api.clientesTodos()).map((r) => mapCustomer(r, companyId)).filter((c) => c.id && c.name);
    const keep = new Set(incoming.map((c) => c.id));
    await db.transaction('rw', db.customers, async () => {
      const existing = await db.customers.where('companyId').equals(companyId).toArray();
      const old = new Map(existing.map((c) => [c.id, c]));
      const stale = existing.filter((c) => !keep.has(c.id) && !isLocal(c.id)).map((c) => [companyId, c.id] as [string, string]);
      if (stale.length) await db.customers.bulkDelete(stale);
      await db.customers.bulkPut(incoming.map((c) => {
        const prev = old.get(c.id);
        return prev ? { ...c, balance: prev.balance, blocked: prev.blocked, overdue: prev.overdue } : c;
      }));
    });
    return { ok: true, count: incoming.length };
  } catch (e) {
    return { ok: false, error: normalizeError(e) };
  }
}
