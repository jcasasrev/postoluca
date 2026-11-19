import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db';
import { seedIfEmpty } from '../seed';
import { clearModalityFolios, parseFolio, seedModalityFolios } from './folio.repo';
import { repos } from '.';

beforeEach(async () => {
  await seedIfEmpty();
  await db.folios.clear();
  clearModalityFolios();
});

describe('folio de ventas pendientes', () => {
  it('es numérico de 10 dígitos y consecutivo; adopta el consecutivo de la modalidad sin retroceder', async () => {
    expect(await repos.folio.next('bdc', 'principal', 'pending')).toBe('0000000001');
    expect(await repos.folio.next('bdc', 'principal', 'pending')).toBe('0000000002');
    await seedModalityFolios('bdc', 'principal', { pending: '0000316200' });
    expect(await repos.folio.next('bdc', 'principal', 'pending')).toBe('0000316200');
    await seedModalityFolios('bdc', 'principal', { pending: '0000000005' });
    expect(await repos.folio.next('bdc', 'principal', 'pending')).toBe('0000316201');
  });
});

describe('folios de la modalidad (convivencia con el POS antiguo)', () => {
  it('parseFolio separa serie y número conservando el ancho', () => {
    expect(parseFolio('X01V229283')).toEqual({ serie: 'X01V', number: 229283, width: 6 });
    expect(parseFolio('X01D004960')).toEqual({ serie: 'X01D', number: 4960, width: 6 });
    expect(parseFolio('SINNUMERO')).toBeNull();
    expect(parseFolio('123')).toBeNull();
  });

  it('la primera venta usa el folio de la modalidad (siguiente a usar) y luego avanza', async () => {
    await seedModalityFolios('bdc', 'principal', { sale: 'X01V229283', return: 'X01D004960' });
    expect(await repos.folio.peek('bdc', 'principal', 'sale')).toBe('X01V229283');
    expect(await repos.folio.next('bdc', 'principal', 'sale')).toBe('X01V229283');
    expect(await repos.folio.next('bdc', 'principal', 'sale')).toBe('X01V229284');
    expect(await repos.folio.next('bdc', 'principal', 'return')).toBe('X01D004960');
  });

  it('si el POS antiguo avanzó, el contador se adelanta; si no, nunca retrocede', async () => {
    await seedModalityFolios('bdc', 'principal', { sale: 'X01V229283' });
    await repos.folio.next('bdc', 'principal', 'sale'); // 229283 usado → siguiente 229284
    await seedModalityFolios('bdc', 'principal', { sale: 'X01V229283' }); // lectura vieja: no retrocede
    expect(await repos.folio.peek('bdc', 'principal', 'sale')).toBe('X01V229284');
    await seedModalityFolios('bdc', 'principal', { sale: 'X01V229290' }); // el POS antiguo ya vendió hasta 229289
    expect(await repos.folio.peek('bdc', 'principal', 'sale')).toBe('X01V229290');
  });

  it('sin folios válidos se conservan las series locales; los demás tipos no cambian', async () => {
    await seedModalityFolios('bdc', 'principal', { sale: 'sin-numero' });
    expect(await repos.folio.peek('bdc', 'principal', 'sale')).toMatch(/^T-\d{6}$/);
    await seedModalityFolios('bdc', 'principal', { sale: 'X01V10' });
    expect(await repos.folio.next('bdc', 'principal', 'invoice')).toMatch(/^A-\d{6}$/);
  });
});
