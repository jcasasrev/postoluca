import { describe, expect, it } from 'vitest';
import { renderPaymentReceipt, type PaymentReceiptInput } from './ticket';

const base: PaymentReceiptInput = {
  legalName: 'Bicicletas del Centro SA de CV', rfc: 'BDC850214KJ3', branchName: 'Sucursal Centro', register: 'Caja 03', cashier: 'Ana Martínez',
  date: new Date('2026-11-05T12:00:00'), customerName: 'ADRIAN BARRAZA DUARTE', methodLabel: 'Efectivo',
  items: [{ folio: 'PG-0003', account: 'X01V136294', kind: 'credit', before: 1092347, amount: 10000, after: 1082347 }]
};

describe('renderPaymentReceipt', () => {
  it('incluye cliente, cuenta, saldo anterior, abono, saldo restante y total', () => {
    const t = renderPaymentReceipt(base).join('\n');
    expect(t).toContain('COMPROBANTE DE PAGO');
    expect(t).toContain('ADRIAN BARRAZA DUARTE');
    expect(t).toContain('Crédito X01V136294');
    expect(t).toContain('$10,923.47');
    expect(t).toContain('$100.00');
    expect(t).toContain('$10,823.47');
    expect(t).toContain('TOTAL PAGADO');
    expect(t).toContain('no es un CFDI');
  });
  it('marca LIQUIDADO cuando el saldo llega a cero y suma varias cuentas', () => {
    const t = renderPaymentReceipt({ ...base, items: [
      { folio: 'PG-1', account: 'AP-1', kind: 'layaway', before: 5000, amount: 5000, after: 0 },
      { folio: 'PG-2', account: 'T-2', kind: 'credit', before: 3000, amount: 1000, after: 2000 }
    ] }).join('\n');
    expect(t).toContain('LIQUIDADO');
    expect(t).toContain('Apartado AP-1');
    expect(t).toMatch(/TOTAL PAGADO\s+\$60\.00/);
  });
  it('respeta el ancho de la impresora y marca reimpresión', () => {
    const lines = renderPaymentReceipt({ ...base, reprint: true }, 40);
    expect(lines.every((l) => l.length <= 40)).toBe(true);
    expect(lines.join('\n')).toContain('REIMPRESION');
  });
});
