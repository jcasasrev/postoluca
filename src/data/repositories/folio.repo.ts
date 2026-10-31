import { db } from '../db';
import type { BranchKey } from '../types';

export type FolioType = 'sale' | 'invoice';

export interface FolioRepository {
  next(companyId: string, branch: BranchKey, type: FolioType): Promise<string>;
}

/** Simula la asignación de folios del sistema actual (AGENTS.md §5.2). */
export const folioRepo: FolioRepository = {
  async next(companyId, branch, type) {
    return db.transaction('rw', db.folios, db.companies, async () => {
      const company = await db.companies.get(companyId);
      if (!company) throw new Error(`Empresa desconocida: ${companyId}`);
      const key = `${companyId}:${branch}:${type}`;
      const row = (await db.folios.get(key)) ?? { key, next: 1 };
      await db.folios.put({ key, next: row.next + 1 });
      const serie = type === 'sale' ? company.serie : company.invoiceSerie;
      return `${serie}-${String(row.next).padStart(6, '0')}`;
    });
  }
};
