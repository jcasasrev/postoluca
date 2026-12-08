import { beforeAll, describe, expect, it } from 'vitest';
import { repos } from './repositories';
import { seedIfEmpty } from './seed';
import { cutX, cutZ, openShift, recordMovement, saveCounts } from './shiftService';

beforeAll(async () => {
  await seedIfEmpty();
});

describe('shiftService', () => {
  it('corte X es informativo: no cierra el turno', async () => {
    const r = await cutX('bdc', 'principal');
    expect(r.sales).toBe(1137000);
    expect(r.expectedCash).toBe(643000);
    expect((await repos.shift.get('bdc', 'principal'))?.open).toBe(true);
  });

  it('corte Z con diferencia exige autorización de gerente', async () => {
    await saveCounts('bdc', 'principal', [4, 2, 5, 3, 2, 0, 2, 2, 0, 0, 1]);
    const r = await cutZ('bdc', 'principal', {});
    expect(r).toMatchObject({ ok: false, reason: 'authorization_required' });
    expect((await repos.shift.get('bdc', 'principal'))?.open).toBe(true);
  });

  it('corte Z con conteo exacto cierra el turno y reporta diferencia cero', async () => {
    await saveCounts('bdc', 'principal', [4, 2, 5, 3, 2, 0, 2, 2, 0, 0, 0]);
    const r = await cutZ('bdc', 'principal', {});
    expect(r).toMatchObject({ ok: true, difference: 0, counted: 643000, expected: 643000 });
    const shift = (await repos.shift.get('bdc', 'principal'))!;
    expect(shift.open).toBe(false);
    expect(shift.cut?.difference).toBe(0);
    const { db } = await import('./db');
    const rows = (await db.outbox.toArray()).filter((o) => o.type === 'shift');
    expect(rows).toMatchObject([{ idempotencyKey: `corte:bdc:principal:${shift.number}`, payload: { action: 'cutZ', snapshot: { number: shift.number, counted: 643000, difference: 0 } } }]);
    expect((rows[0].payload as { snapshot: { folio: string } }).snapshot.folio).toMatch(/^\d{10}$/);
  });

  it('un turno cerrado no se vuelve a cerrar ni admite movimientos', async () => {
    expect(await cutZ('bdc', 'principal', {})).toMatchObject({ ok: false, reason: 'closed' });
    expect(await recordMovement('bdc', 'principal', { kind: 'out', amount: 100, reason: 'x', authorizedBy: 'G' })).toMatchObject({ ok: false, reason: 'closed' });
  });

  it('abrir turno crea uno nuevo con el fondo y contadores en cero', async () => {
    const r = await openShift('bdc', 'principal', 100000);
    expect(r.ok).toBe(true);
    const shift = (await repos.shift.get('bdc', 'principal'))!;
    expect(shift).toMatchObject({ open: true, number: 13, opening: 100000, tickets: 0, salesTotal: 0, cashSales: 0 });
  });

  it('no se puede abrir un turno si ya hay uno abierto', async () => {
    expect(await openShift('bdc', 'principal', 100000)).toMatchObject({ ok: false, reason: 'already_open' });
  });

  it('un retiro exige autorizante, monto positivo y no exceder el efectivo esperado', async () => {
    expect(await recordMovement('bdc', 'principal', { kind: 'out', amount: 1000, reason: 'Bóveda', authorizedBy: '' })).toMatchObject({ ok: false, reason: 'authorization_required' });
    expect(await recordMovement('bdc', 'principal', { kind: 'out', amount: 0, reason: 'Bóveda', authorizedBy: 'G' })).toMatchObject({ ok: false, reason: 'invalid_amount' });
    expect(await recordMovement('bdc', 'principal', { kind: 'out', amount: 999999, reason: 'Bóveda', authorizedBy: 'G' })).toMatchObject({ ok: false, reason: 'insufficient' });
    expect(await recordMovement('bdc', 'principal', { kind: 'out', amount: 30000, reason: 'Bóveda', authorizedBy: 'G. Salas' })).toMatchObject({ ok: true });
    const shift = (await repos.shift.get('bdc', 'principal'))!;
    expect(shift.withdrawals).toBe(30000);
    expect(shift.movements).toHaveLength(1);
  });
});
