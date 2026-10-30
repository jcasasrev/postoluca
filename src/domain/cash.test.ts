import { describe, expect, it } from 'vitest';
import { DENOMS, cashDifference, countTotal } from './cash';

describe('cash', () => {
  it('DENOMS tiene 11 denominaciones de $1,000 a $0.50', () => {
    expect(DENOMS).toHaveLength(11);
    expect(DENOMS[0].value).toBe(100000);
    expect(DENOMS[10].value).toBe(50);
  });
  it('countTotal multiplica piezas por denominación', () => {
    expect(countTotal([4, 2, 5, 3, 2, 0, 2, 2, 0, 0, 0])).toBe(643000);
  });
  it('cashDifference es contado menos esperado', () => {
    expect(cashDifference(643000, 650000)).toBe(-7000);
  });
});
