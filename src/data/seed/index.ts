import { db } from '../db';
import type { SeedData } from '../types';
import { clearProductIndex } from '../repositories/product.repo';
import { bdcSeed } from './bdc';
import { rlrSeed } from './rlr';
import { IC_FOLIO, IC_SEED } from './intercompany';
import { PROMOTIONS } from './promotions';

export const SEEDS: SeedData[] = [bdcSeed, rlrSeed];

/** Empresa real aún no leída: «bdc» queda como contenedor y se sustituye al sincronizar `/empresa`. */
const API_COMPANY_BASE = { short: 'Bicicletas Don Nabor', legal: 'Bicicletas Don Nabor', rfc: '', csd: '', promoText: '' };

/** En modo api el catálogo viene del backend: no se siembran productos de prueba. */
export async function seedIfEmpty(opts: { products?: boolean; customers?: boolean; accounts?: boolean; demoCompanies?: boolean } = {}): Promise<void> {
  const demoCompanies = opts.demoCompanies ?? true; // en modo api solo existe la empresa real
  const withProducts = opts.products ?? true;
  const withCustomers = opts.customers ?? true; // en modo api solo se siembra «Público en general»
  const withAccounts = opts.accounts ?? true; // en modo api la cartera viene del backend: sin ventas a crédito, apartados ni pagos de prueba
  if ((await db.companies.count()) > 0) {
    if (!withAccounts) await purgeDemoAccounts();
    if (!demoCompanies) await purgeDemoCompanies();
    return;
  }
  await db.transaction(
    'rw',
    [db.companies, db.products, db.customers, db.sales, db.shifts, db.transfers, db.payments, db.layaways, db.folios, db.intercompany, db.promotions],
    async () => {
      for (const s of demoCompanies ? SEEDS : [bdcSeed]) {
        await db.companies.put(demoCompanies ? s.company : { ...s.company, ...API_COMPANY_BASE });
        if (withProducts) await db.products.bulkPut(s.products);
        await db.customers.bulkPut(withCustomers ? s.customers : s.customers.filter((c) => c.id === 'public'));
        await db.sales.bulkPut(withAccounts ? s.sales : s.sales.filter((x) => x.method !== 'credit'));
        await db.shifts.bulkPut(s.shifts);
        await db.transfers.bulkPut(s.transfers);
        if (withAccounts) {
          await db.payments.bulkPut(s.payments);
          await db.layaways.bulkPut(s.layaways);
        }
        await db.folios.bulkPut(s.folios);
      }
      if (demoCompanies) await db.intercompany.bulkPut(IC_SEED);
      await db.promotions.bulkPut(PROMOTIONS);
      await db.folios.put(IC_FOLIO);
    }
  );
}

/** Retira de un dispositivo ya sembrado las cuentas, apartados y pagos de prueba (solo los ids de la semilla). */
export async function purgeDemoAccounts(): Promise<void> {
  const sales = SEEDS.flatMap((s) => s.sales.filter((x) => x.method === 'credit').map((x) => [s.company.id, x.id] as [string, string]));
  const layaways = SEEDS.flatMap((s) => s.layaways.map((x) => [s.company.id, x.id] as [string, string]));
  const payments = SEEDS.flatMap((s) => s.payments.map((x) => [s.company.id, x.id] as [string, string]));
  await db.transaction('rw', db.sales, db.layaways, db.payments, async () => {
    await db.sales.bulkDelete(sales);
    await db.layaways.bulkDelete(layaways);
    await db.payments.bulkDelete(payments);
  });
}

/** Retira de un dispositivo ya sembrado las empresas de prueba que no son la real (todas menos «bdc»), sus datos y las operaciones intercompany. */
export async function purgeDemoCompanies(): Promise<void> {
  const ids = SEEDS.map((s) => s.company.id).filter((id) => id !== bdcSeed.company.id);
  const tables = [db.products, db.customers, db.sales, db.shifts, db.transfers, db.payments, db.returns, db.layaways, db.pendingSales, db.invoices, db.audit, db.promotions, db.categories, db.receivables];
  await db.transaction('rw', [db.companies, db.intercompany, db.folios, ...tables], async () => {
    for (const id of ids) {
      await db.companies.delete(id);
      for (const t of tables) await t.where('companyId').equals(id).delete();
      await db.folios.where('key').startsWith(`${id}:`).delete();
    }
    await db.intercompany.clear();
  });
}

export async function resetAndSeed(): Promise<void> {
  await Promise.all(db.tables.map((t) => t.clear()));
  clearProductIndex();
  await seedIfEmpty();
}
