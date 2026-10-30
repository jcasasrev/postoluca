import { describe, expect, it } from 'vitest';
import { formatMoney, splitIva, toCents } from './money';

describe('money', () => {
  it('splitIva separa IVA 16% incluido de 143700', () => {
    expect(splitIva(143700)).toEqual({ subtotal: 123879, iva: 19821 });
  });
  it('splitIva de 0 es cero', () => {
    expect(splitIva(0)).toEqual({ subtotal: 0, iva: 0 });
  });
  it('formatMoney formatea centavos', () => {
    expect(formatMoney(143700)).toBe('$1,437.00');
    expect(formatMoney(-500)).toBe('-$5.00');
  });
  it('toCents interpreta texto y rechaza basura', () => {
    expect(toCents('1,437.5')).toBe(143750);
    expect(toCents('abc')).toBe(0);
  });
});
