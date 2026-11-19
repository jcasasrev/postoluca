import { describe, expect, it } from 'vitest';
import { renderReturnTicket, TICKET_COLUMNS } from './ticket';

const base = {
  legalName: 'Bicicletas del Centro', rfc: 'BDC010101AAA', branchName: 'Principal', register: 'Caja 1', cashier: 'Ana',
  folio: 'DV-000012', saleId: 'T-001281', date: new Date('2026-11-18T16:00:00'), customerName: 'Taller Ruiz', reason: 'Defectuoso', authorizedBy: 'Gerente',
  lines: [{ name: 'Cámara 26', qty: 1, amount: 14900 }], total: 14900
};

describe('ticket de devolución', () => {
  it('imprime folio, venta origen, partidas, total y que no es CFDI, sin pasar de 40 columnas', () => {
    const t = renderReturnTicket({ ...base, resolution: { kind: 'refund', amount: 14900, methodLabel: 'Efectivo' } });
    const text = t.join('\n');
    expect(text).toContain('NOTA DE CREDITO');
    expect(text).toContain('DV-000012');
    expect(text).toContain('T-001281');
    expect(text).toContain('Reembolso (Efectivo)');
    expect(text).toContain('no es un CFDI');
    expect(t.every((l) => l.length <= TICKET_COLUMNS)).toBe(true);
  });

  it('en un cambio indica la venta generada y la diferencia cobrada', () => {
    const text = renderReturnTicket({ ...base, resolution: { kind: 'exchange', saleFolio: 'T-001290', settlement: 'collect', amount: 5000, methodLabel: 'Efectivo' }, creditNote: true }).join('\n');
    expect(text).toContain('venta T-001290');
    expect(text).toContain('Diferencia cobrada');
    expect(text).toContain('nota de credito CFDI');
  });

  it('saldo a favor muestra monto y vigencia', () => {
    const text = renderReturnTicket({ ...base, resolution: { kind: 'credit', amount: 14900, expiresAt: '2026-12-18' } }).join('\n');
    expect(text).toContain('Saldo a favor');
    expect(text).toContain('Vigencia');
  });
});
