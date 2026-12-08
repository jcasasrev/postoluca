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

/**
 * Retira de un dispositivo ya sembrado las cuentas, apartados y pagos de prueba. Solo borra el registro si sigue siendo el de la
 * semilla (mismo cliente e importes): un documento real que reutilizó un folio de prueba (p. ej. «PG-0001») no se toca, porque su
 * fila de sincronización quedaría sin pago que enviar. También adelanta los contadores de apartados y pagos para no volver a
 * asignar folios de la semilla.
 */
export async function purgeDemoAccounts(): Promise<void> {
  await db.transaction('rw', [db.sales, db.layaways, db.payments, db.folios, db.companies], async () => {
    for (const s of SEEDS) {
      const c = s.company.id;
      for (const x of s.sales.filter((y) => y.method === 'credit')) {
        const cur = await db.sales.get([c, x.id]);
        if (cur && cur.customerName === x.customerName && cur.total === x.total) await db.sales.delete([c, x.id]);
      }
      for (const x of s.layaways) {
        const cur = await db.layaways.get([c, x.id]);
        if (cur && cur.customerName === x.customerName && cur.total === x.total && cur.deposit === x.deposit) await db.layaways.delete([c, x.id]);
      }
      for (const x of s.payments) {
        const cur = await db.payments.get([c, x.id]);
        if (cur && cur.customerName === x.customerName && cur.amount === x.amount && cur.uuid === x.uuid) await db.payments.delete([c, x.id]);
      }
      if (!(await db.companies.get(c))) continue;
      for (const f of s.folios.filter((y) => /:all:(payment|layaway)$/.test(y.key))) {
        const cur = await db.folios.get(f.key);
        if (!cur || cur.next < f.next) await db.folios.put({ key: f.key, next: f.next });
      }
    }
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
