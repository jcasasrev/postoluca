import { db } from '../db';
import type { BranchKey } from '../types';

export type FolioType = 'sale' | 'invoice' | 'return';

export interface FolioRepository {
  next(companyId: string, branch: BranchKey, type: FolioType): Promise<string>;
  peek(companyId: string, branch: BranchKey, type: FolioType): Promise<string>;
}

async function format(companyId: string, branch: BranchKey, type: FolioType, consume: boolean): Promise<string> {
  const company = await db.companies.get(companyId);
  if (!company) throw new Error(`Empresa desconocida: ${companyId}`);
  const key = `${companyId}:${branch}:${type}`;
  const row = (await db.folios.get(key)) ?? { key, next: 1 };
  if (consume) await db.folios.put({ key, next: row.next + 1 });
  const serie = type === 'sale' ? company.serie : type === 'invoice' ? company.invoiceSerie : 'DV';
  return `${serie}-${String(row.next).padStart(type === 'return' ? 4 : 6, '0')}`;
}

/** Simula la asignación de folios del sistema actual (AGENTS.md §5.2). */
export const folioRepo: FolioRepository = {
  next: (companyId, branch, type) =>
    db.transaction('rw', db.folios, db.companies, () => format(companyId, branch, type, true)),
  peek: (companyId, branch, type) => format(companyId, branch, type, false)
};
