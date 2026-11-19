import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db';
import { purgeDemoCompanies, seedIfEmpty } from '.';

beforeEach(async () => { await Promise.all(db.tables.map((t) => t.clear())); });

describe('empresas en modo api', () => {
  it('sin empresas de prueba solo se siembra la real (contenedor «bdc»), sin intercompany', async () => {
    await seedIfEmpty({ demoCompanies: false, products: false, customers: false, accounts: false });
    expect((await db.companies.toArray()).map((c) => c.id)).toEqual(['bdc']);
    expect(await db.intercompany.count()).toBe(0);
  });

  it('un dispositivo ya sembrado pierde la empresa de prueba «rlr» y sus datos', async () => {
    await seedIfEmpty();
    expect(await db.companies.count()).toBe(2);
    await purgeDemoCompanies();
    expect((await db.companies.toArray()).map((c) => c.id)).toEqual(['bdc']);
    expect(await db.products.where('companyId').equals('rlr').count()).toBe(0);
    expect(await db.products.where('companyId').equals('bdc').count()).toBeGreaterThan(0);
  });
});
