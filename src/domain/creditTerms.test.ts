import { describe, expect, it } from 'vitest';
import { customerDays, daysUntil } from './creditTerms';

describe('días de crédito', () => {
  it('toma los días de la condición del cliente; contado o vacío = 0', () => {
    expect(customerDays('Crédito 30 días')).toBe(30);
    expect(customerDays('Contado')).toBe(0);
    expect(customerDays(undefined)).toBe(0);
  });
  it('días de hoy a una fecha, sin negativos', () => {
    const now = Date.parse('2026-11-18T10:00:00Z');
    expect(daysUntil('2026-12-18', now)).toBe(30);
    expect(daysUntil('2026-11-01', now)).toBe(0);
  });
});
