import { ulid } from 'ulid';
import { atomic } from './tx';
import { enqueue } from './outbox';
import { countTotal, expectedCash } from '../domain/cash';
import { repos } from './repositories';
import type { BranchKey, Shift } from './types';

export interface ShiftReport {
  number: number;
  sales: number;
  tickets: number;
  average: number;
  cash: number;
  card: number;
  transfer: number;
  credit: number;
  voucher: number;
  expectedCash: number;
}

export type ShiftError = 'closed' | 'already_open' | 'authorization_required' | 'invalid_amount' | 'insufficient' | 'missing';

function report(s: Shift): ShiftReport {
  return {
    number: s.number, sales: s.salesTotal, tickets: s.tickets,
    average: s.tickets ? Math.round(s.salesTotal / s.tickets) : 0,
    cash: s.cashSales, card: s.cardSales, transfer: s.transferSales, credit: s.creditSales, voucher: s.voucherSales ?? 0,
    expectedCash: expectedCash(s)
  };
}

export async function getReport(companyId: string, branch: BranchKey): Promise<ShiftReport | null> {
  const s = await repos.shift.get(companyId, branch);
  return s ? report(s) : null;
}

/** Corte X: informativo, no modifica el turno. */
export async function cutX(companyId: string, branch: BranchKey): Promise<ShiftReport> {
  const s = await repos.shift.get(companyId, branch);
  if (!s) throw new Error('Turno inexistente');
  return report(s);
}

export async function saveCounts(companyId: string, branch: BranchKey, counts: number[]): Promise<void> {
  const s = await repos.shift.get(companyId, branch);
  if (s) await repos.shift.save({ ...s, counts });
}

/** Corte Z: cierra el turno. Una diferencia en el arqueo exige autorización; los borradores no bloquean el cierre. */
async function cutZTx(
  companyId: string, branch: BranchKey, opts: { authorizedBy?: string }
): Promise<{ ok: true; counted: number; expected: number; difference: number } | { ok: false; reason: ShiftError }> {
  const s = await repos.shift.get(companyId, branch);
  if (!s) return { ok: false, reason: 'missing' };
  if (!s.open) return { ok: false, reason: 'closed' };
  const counted = countTotal(s.counts);
  const expected = expectedCash(s);
  const difference = counted - expected;
  if (difference !== 0 && !opts.authorizedBy) return { ok: false, reason: 'authorization_required' };
  await repos.shift.save({
    ...s, open: false, closedAt: new Date().toISOString(),
    cut: { counted, expected, difference, authorizedBy: opts.authorizedBy }
  });
  return { ok: true, counted, expected, difference };
}

async function openShiftTx(
  companyId: string, branch: BranchKey, fund: number
): Promise<{ ok: true } | { ok: false; reason: ShiftError }> {
  const s = await repos.shift.get(companyId, branch);
  if (!s) return { ok: false, reason: 'missing' };
  if (s.open) return { ok: false, reason: 'already_open' };
  if (fund < 0) return { ok: false, reason: 'invalid_amount' };
  const hh = new Date().toTimeString().slice(0, 5);
  await repos.shift.save({
    key: s.key, companyId, branch, open: true, number: s.number + 1, openedAt: hh, tickets: 0, salesTotal: 0,
    cashSales: 0, cardSales: 0, transferSales: 0, creditSales: 0, cashRefunds: 0, opening: fund, withdrawals: 0,
    deposits: 0, counts: new Array(11).fill(0), movements: []
  });
  return { ok: true };
}

async function recordMovementTx(
  companyId: string, branch: BranchKey,
  m: { kind: 'in' | 'out'; amount: number; reason: string; authorizedBy: string }
): Promise<{ ok: true } | { ok: false; reason: ShiftError }> {
  const s = await repos.shift.get(companyId, branch);
  if (!s) return { ok: false, reason: 'missing' };
  if (!s.open) return { ok: false, reason: 'closed' };
  if (!m.authorizedBy.trim()) return { ok: false, reason: 'authorization_required' };
  if (!(m.amount > 0)) return { ok: false, reason: 'invalid_amount' };
  if (m.kind === 'out' && m.amount > expectedCash(s)) return { ok: false, reason: 'insufficient' };
  const movement = {
    id: ulid(), kind: m.kind, amount: m.amount, reason: m.reason, authorizedBy: m.authorizedBy, at: new Date().toISOString()
  };
  await repos.shift.save({
    ...s,
    withdrawals: s.withdrawals + (m.kind === 'out' ? m.amount : 0),
    deposits: (s.deposits ?? 0) + (m.kind === 'in' ? m.amount : 0),
    movements: [...(s.movements ?? []), movement]
  });
  return { ok: true };
}

export const cutZ = (...a: Parameters<typeof cutZTx>) => atomic(async () => {
  const r = await cutZTx(...a);
  if (r.ok) await enqueue({ type: 'shift', companyId: a[0], payload: { action: 'cutZ', branch: a[1], counted: r.counted, expected: r.expected, difference: r.difference } });
  return r;
});
export const openShift = (...a: Parameters<typeof openShiftTx>) => atomic(async () => {
  const r = await openShiftTx(...a);
  if (r.ok) await enqueue({ type: 'shift', companyId: a[0], payload: { action: 'open', branch: a[1], fund: a[2] } });
  return r;
});
export const recordMovement = (...a: Parameters<typeof recordMovementTx>) => atomic(async () => {
  const r = await recordMovementTx(...a);
  if (r.ok) await enqueue({ type: 'cash', companyId: a[0], payload: { branch: a[1], ...a[2] } });
  return r;
});
