import { db } from '../db';
import type { SeedData } from '../types';
import { clearProductIndex } from '../repositories/product.repo';
import { bdcSeed } from './bdc';
import { rlrSeed } from './rlr';

export const SEEDS: SeedData[] = [bdcSeed, rlrSeed];

export async function seedIfEmpty(): Promise<void> {
  if ((await db.companies.count()) > 0) return;
  await db.transaction(
    'rw',
    [db.companies, db.products, db.customers, db.sales, db.shifts, db.transfers, db.payments, db.layaways, db.folios],
    async () => {
      for (const s of SEEDS) {
        await db.companies.put(s.company);
        await db.products.bulkPut(s.products);
        await db.customers.bulkPut(s.customers);
        await db.sales.bulkPut(s.sales);
        await db.shifts.bulkPut(s.shifts);
        await db.transfers.bulkPut(s.transfers);
        await db.payments.bulkPut(s.payments);
        await db.layaways.bulkPut(s.layaways);
        await db.folios.bulkPut(s.folios);
      }
    }
  );
}

export async function resetAndSeed(): Promise<void> {
  await Promise.all(db.tables.map((t) => t.clear()));
  clearProductIndex();
  await seedIfEmpty();
}
