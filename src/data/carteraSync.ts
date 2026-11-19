import type { Posnbr } from '../api/posnbr';
import { mapCartera } from '../api/posnbr';
import { normalizeError, type ApiError } from '../api/errors';
import { db } from './db';

export type CarteraResult = { ok: true; count: number } | { ok: false; error: ApiError };

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Trae la cartera del backend a Dexie (caché offline) y reemplaza la de la empresa: los saldos del backend mandan.
 * Fija `balance`/`overdue` de los clientes coincidentes. Si falla, la caché queda intacta.
 */
export async function syncCartera(api: Pick<Posnbr, 'cartera'>, companyId: string, kosu: string): Promise<CarteraResult> {
  try {
    const rows = (await api.cartera(kosu)).map((r) => mapCartera(r, companyId)).filter((r) => r.id && r.customerId && r.balance > 0);
    const balance = new Map<string, number>();
    const overdue = new Set<string>();
    for (const r of rows) {
      balance.set(r.customerId, (balance.get(r.customerId) ?? 0) + r.balance);
      if (r.kind === 'credit' && r.dueDate && r.dueDate < today()) overdue.add(r.customerId);
    }
    await db.transaction('rw', db.receivables, db.customers, async () => {
      await db.receivables.where('companyId').equals(companyId).delete();
      await db.receivables.bulkPut(rows);
      const customers = await db.customers.where('companyId').equals(companyId).toArray();
      await db.customers.bulkPut(customers.map((c) => ({ ...c, balance: balance.get(c.id) ?? 0, overdue: overdue.has(c.id) || undefined })));
    });
    return { ok: true, count: rows.length };
  } catch (e) {
    return { ok: false, error: normalizeError(e) };
  }
}
