import { db } from '../db';
import type { BranchKey } from '../types';

export type FolioType = 'sale' | 'invoice' | 'return' | 'layaway' | 'payment' | 'transfer';

export interface FolioRepository {
  next(companyId: string, branch: BranchKey, type: FolioType): Promise<string>;
  peek(companyId: string, branch: BranchKey, type: FolioType): Promise<string>;
}

const COMPANY_WIDE: FolioType[] = ['return', 'layaway', 'payment', 'transfer'];
const SERIES: Record<'return' | 'layaway' | 'payment' | 'transfer', string> = { return: 'DV', layaway: 'AP', payment: 'PG', transfer: 'PED' };

async function format(companyId: string, branch: BranchKey, type: FolioType, consume: boolean): Promise<string> {
  const company = await db.companies.get(companyId);
  if (!company) throw new Error(`Empresa desconocida: ${companyId}`);
  // Devoluciones, apartados y pagos se numeran por empresa: sus ids son únicos por [empresa+id].
  const scope = COMPANY_WIDE.includes(type) ? 'all' : branch;
  const key = `${companyId}:${scope}:${type}`;
  const row = (await db.folios.get(key)) ?? { key, next: 1 };
  if (consume) await db.folios.put({ key, next: row.next + 1 });
  // Cada sucursal tiene su propia serie para que sus ids no choquen en [empresa+id] (series pre-particionadas, AGENTS.md §5.2).
  const branchTag = scope === 'alterno' ? '2' : '';
  const serie = (type === 'sale' ? company.serie : type === 'invoice' ? company.invoiceSerie : SERIES[type]) + branchTag;
  const pad = type === 'sale' || type === 'invoice' ? 6 : 4;
  return `${serie}-${String(row.next).padStart(pad, '0')}`;
}

/** Simula la asignación de folios del sistema actual (AGENTS.md §5.2). */
export const folioRepo: FolioRepository = {
  next: (companyId, branch, type) =>
    db.transaction('rw', db.folios, db.companies, () => format(companyId, branch, type, true)),
  peek: (companyId, branch, type) => format(companyId, branch, type, false)
};
