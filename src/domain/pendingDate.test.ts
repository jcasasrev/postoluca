import { describe, expect, it } from 'vitest';
import { pendingStamp } from './pendingDate';

const now = new Date(2026, 10, 18, 9, 0); // 18 nov 2026, hora local

describe('pendingStamp', () => {
  it('la emisión del servidor (medianoche UTC) conserva su día, sin retroceder por la zona horaria', () => {
    expect(pendingStamp('2026-11-17T00:00:00.000Z', now)).toMatch(/^17 nov/);
    expect(pendingStamp('2026-11-17', now)).toMatch(/^17 nov/);
  });
  it('una fecha de hoy sin hora dice «Hoy»', () => {
    expect(pendingStamp('2026-11-18T00:00:00.000Z', now)).toBe('Hoy');
  });
  it('una venta local con hora muestra la hora si es de hoy, o día y hora si no', () => {
    expect(pendingStamp(new Date(2026, 10, 18, 8, 5).toISOString(), now)).toBe('08:05');
    expect(pendingStamp(new Date(2026, 10, 16, 14, 30).toISOString(), now)).toMatch(/^16 nov 14:30$/);
  });
  it('un texto que no es fecha se recorta', () => { expect(pendingStamp('sin fecha aquí', now)).toBe('sin fecha '); });
});
