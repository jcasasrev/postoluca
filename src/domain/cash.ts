export const DENOMS = [
  { value: 100000, label: '$1,000' }, { value: 50000, label: '$500' }, { value: 20000, label: '$200' },
  { value: 10000, label: '$100' }, { value: 5000, label: '$50' }, { value: 2000, label: '$20' },
  { value: 1000, label: '$10' }, { value: 500, label: '$5' }, { value: 200, label: '$2' },
  { value: 100, label: '$1' }, { value: 50, label: '$0.50' }
] as const;

export function countTotal(counts: number[]): number {
  return DENOMS.reduce((sum, d, i) => sum + d.value * (counts[i] ?? 0), 0);
}

export function cashDifference(counted: number, expected: number): number {
  return counted - expected;
}

export interface CashFlow {
  opening: number;
  cashSales: number;
  withdrawals: number;
  deposits?: number;
  cashRefunds: number;
}

export function expectedCash(s: CashFlow): number {
  return s.opening + s.cashSales + (s.deposits ?? 0) - s.withdrawals - s.cashRefunds;
}
