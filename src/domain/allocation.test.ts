import { describe, expect, it } from 'vitest';
import { allocatePayment } from './allocation';

const targets = [
  { id: 'B', balance: 50000, dueDate: '2026-11-10' },
  { id: 'A', balance: 30000, dueDate: '2026-11-01' },
  { id: 'C', balance: 20000 }
];

describe('allocatePayment', () => {
  it('aplica primero a la cuenta que vence antes', () => {
    const r = allocatePayment(40000, targets);
    expect(r.allocations).toEqual([
      { id: 'A', amount: 30000, balanceAfter: 0 },
      { id: 'B', amount: 10000, balanceAfter: 40000 }
    ]);
    expect(r.unapplied).toBe(0);
  });
  it('un abono mayor al saldo total deja monto sin aplicar', () => {
    const r = allocatePayment(150000, targets);
    expect(r.allocations.reduce((s, a) => s + a.amount, 0)).toBe(100000);
    expect(r.unapplied).toBe(50000);
  });
  it('monto cero o negativo no aplica nada', () => {
    expect(allocatePayment(0, targets)).toEqual({ allocations: [], unapplied: 0 });
    expect(allocatePayment(-5, targets)).toEqual({ allocations: [], unapplied: 0 });
  });
  it('las cuentas sin fecha se aplican al final y los saldos nunca quedan negativos', () => {
    const r = allocatePayment(100000, targets);
    expect(r.allocations.at(-1)?.id).toBe('C');
    expect(r.allocations.every((a) => a.balanceAfter >= 0)).toBe(true);
  });
});
