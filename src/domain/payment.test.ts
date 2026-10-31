import { describe, expect, it } from 'vitest';
import { validatePayment } from './payment';
import { renderTicket, TICKET_COLUMNS, type TicketInput } from './ticket';

describe('validatePayment', () => {
  it('efectivo menor al total se rechaza indicando lo que falta', () => {
    const r = validatePayment(143700, [{ method: 'cash', amount: 10000 }]);
    expect(r.ok).toBe(false);
    expect(r.error).toContain('$1,337.00');
  });
  it('efectivo mayor calcula el cambio', () => {
    expect(validatePayment(143700, [{ method: 'cash', amount: 150000 }])).toEqual({ ok: true, change: 6300 });
  });
  it('pago mixto que suma el total es válido sin cambio', () => {
    expect(validatePayment(143700, [{ method: 'cash', amount: 50000 }, { method: 'card', amount: 93700 }])).toEqual({ ok: true, change: 0 });
  });
  it('pago mixto que no suma el total se rechaza', () => {
    expect(validatePayment(143700, [{ method: 'cash', amount: 50000 }, { method: 'card', amount: 50000 }]).ok).toBe(false);
  });
  it('tarjeta o transferencia por más del total se rechaza (no hay cambio)', () => {
    expect(validatePayment(10000, [{ method: 'card', amount: 12000 }]).ok).toBe(false);
  });
  it('sin pagos o con monto cero se rechaza', () => {
    expect(validatePayment(10000, []).ok).toBe(false);
    expect(validatePayment(10000, [{ method: 'cash', amount: 0 }]).ok).toBe(false);
  });
});

const input: TicketInput = {
  legalName: 'Bicicletas del Centro, S.A. de C.V.', rfc: 'BDC850214KJ3', branchName: 'Sucursal Centro',
  register: 'Caja 03', cashier: 'Ana Martínez', folio: 'T-001284', date: new Date('2026-10-23T12:41:00'),
  customerName: 'Público en general',
  lines: [
    { name: 'Cámara 29" Presta con nombre extraordinariamente largo para forzar el ajuste', qty: 2, unitPrice: 14900 },
    { name: 'Cadena Shimano HG54 10v', qty: 1, unitPrice: 68900 }
  ],
  payments: [{ method: 'cash', amount: 100000 }], change: 1300
};

describe('renderTicket', () => {
  const lines = renderTicket(input);
  it('ninguna línea excede 48 columnas', () => {
    expect(TICKET_COLUMNS).toBe(48);
    expect(lines.every((l) => l.length <= 48)).toBe(true);
  });
  it('incluye razón social, RFC, sucursal, caja, cajero y folio', () => {
    const text = lines.join('\n');
    for (const s of ['Bicicletas del Centro', 'BDC850214KJ3', 'Sucursal Centro', 'Caja 03', 'Ana Martínez', 'T-001284']) {
      expect(text).toContain(s);
    }
  });
  it('muestra total, IVA incluido y la leyenda de que no es CFDI', () => {
    const text = lines.join('\n');
    expect(text).toContain('$987.00');
    expect(text).toContain('IVA 16% incluido');
    expect(text).toMatch(/no es un CFDI/i);
  });
});
