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
    expect(validatePayment(143700, [{ method: 'cash', amount: 50000 }, { method: 'card', amount: 93700, bank: 'BBVA' }])).toEqual({ ok: true, change: 0 });
  });
  it('tarjeta exige institución bancaria; efectivo, transferencia y tarjeta en cero no', () => {
    const r = validatePayment(10000, [{ method: 'card', amount: 10000 }]);
    expect(r.ok).toBe(false);
    expect(r.error).toContain('institución bancaria');
    expect(validatePayment(10000, [{ method: 'card', amount: 10000, bank: 'BBVA' }]).ok).toBe(true);
    expect(validatePayment(10000, [{ method: 'transfer', amount: 10000 }]).ok).toBe(true);
    expect(validatePayment(10000, [{ method: 'cash', amount: 10000 }, { method: 'card', amount: 0 }]).ok).toBe(true);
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
  it('ninguna línea excede 40 columnas', () => {
    expect(TICKET_COLUMNS).toBe(40);
    expect(lines.every((l) => l.length <= 40)).toBe(true);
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

describe('renderTicket con otro ancho', () => {
  it('respeta 40 columnas (TM-U220D)', () => {
    const t = renderTicket({
      legalName: 'Bicicletas del Centro SA de CV', rfc: 'BDC010101AB1', branchName: 'Matriz', register: 'Caja 1', cashier: 'Ana', folio: 'A-1',
      date: new Date('2026-01-01T12:00:00'), customerName: 'Público en general',
      lines: [{ name: 'Cadena de transmisión reforzada para bicicleta de montaña', qty: 2, unitPrice: 15000 }], payments: [{ method: 'cash', amount: 30000 }], change: 0
    }, 40);
    expect(Math.max(...t.map((l) => l.length))).toBeLessThanOrEqual(40);
  });
});

describe('descuento de lista (taller) en el ticket', () => {
  it('imprime el precio de lista, el descuento y el total ya con descuento', () => {
    const t = renderTicket({
      legalName: 'X', rfc: 'R', branchName: 'S', register: 'C1', cashier: 'A', folio: 'F1', date: new Date(2026, 10, 9, 12, 0),
      customerName: 'Taller', priceListName: 'taller 15%',
      lines: [{ name: 'Cámara', qty: 2, unitPrice: 8500, listPrice: 10000 }], payments: [{ method: 'cash', amount: 17000 }], change: 0
    });
    const text = t.join('\n');
    expect(text).toContain('2 x $100.00');
    expect(text).toMatch(/Descuento taller 15%\s+-\$30\.00/);
    expect(text).toMatch(/TOTAL\s+\$170\.00/);
    expect(t.every((l) => l.length <= 40)).toBe(true);
  });
});

describe('ticket de crédito y apartado', () => {
  const base: TicketInput = { ...input, payments: [], change: 0 };
  it('crédito: título, plazo, vencimiento, saldos y firma; sin formas de pago', () => {
    const t = renderTicket({ ...base, kind: 'credit', account: { terms: 'Crédito 30 días', dueDate: '2026-12-09', balance: 5000, customerBalance: 12000 } });
    const text = t.join('\n');
    expect(text).toContain('VENTA A CREDITO');
    expect(text).toContain('Plazo: Crédito 30 días');
    expect(text).toMatch(/Vence:\s+09\/12\/26/);
    expect(text).toMatch(/Saldo del cliente\s+\$120\.00/);
    expect(text).toContain('Firma del cliente');
    expect(text).not.toContain('Efectivo');
    expect(t.every((l) => l.length <= TICKET_COLUMNS)).toBe(true);
  });
  it('apartado: anticipo, saldo pendiente y fecha límite', () => {
    const t = renderTicket({ ...base, kind: 'layaway', account: { methodLabel: 'Efectivo', deposit: 2000, balance: 8000, dueDate: '2027-02-07' } });
    const text = t.join('\n');
    expect(text).toContain('APARTADO');
    expect(text).toMatch(/Anticipo \(Efectivo\)\s+\$20\.00/);
    expect(text).toMatch(/Saldo pendiente\s+\$80\.00/);
    expect(text).toContain('Fecha limite');
    expect(t.every((l) => l.length <= TICKET_COLUMNS)).toBe(true);
  });
  it('la venta de contado no cambia', () => {
    expect(renderTicket(input).join('\n')).not.toContain('VENTA A CREDITO');
  });
});
