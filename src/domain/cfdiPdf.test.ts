import { describe, expect, it } from 'vitest';
import { amountInWords, buildCfdiModel, type BuildInput } from './cfdiPdf';

describe('amountInWords', () => {
  it.each([
    [50, 'CERO PESOS CON 50/100 M.N.'],
    [100, 'UN PESO CON 00/100 M.N.'],
    [100000 + 1, 'MIL PESOS CON 01/100 M.N.'],
    [1092347, 'DIEZ MIL NOVECIENTOS VEINTITRÉS PESOS CON 47/100 M.N.'],
    [10000, 'CIEN PESOS CON 00/100 M.N.'],
    [2150000, 'VEINTIÚN MIL QUINIENTOS PESOS CON 00/100 M.N.'],
    [100000000, 'UN MILLÓN DE PESOS CON 00/100 M.N.'],
    [123456789, 'UN MILLÓN DOSCIENTOS TREINTA Y CUATRO MIL QUINIENTOS SESENTA Y SIETE PESOS CON 89/100 M.N.']
  ])('%i → %s', (cents, words) => expect(amountInWords(cents)).toBe(words));
});

const company = { legal: 'Bicicletas del Centro, S.A. de C.V.', rfc: 'BDC850214KJ3', invoiceSerie: 'FA' };
const sale = (id: string, lines: BuildInput['sales'][number]['lines'], total: number) => ({ id, lines, total });
const net = (s: { total: number }) => s.total;

describe('buildCfdiModel', () => {
  it('individual: conceptos de la venta, descuento, claves SAT y totales que cuadran', () => {
    const s = sale('T-1', [
      { productId: 'a', name: 'Cadena 1/2', qty: 2, price: 11600, returned: 0, discount: 1160 },
      { productId: 'b', name: 'Cámara', qty: 1, price: 5800, returned: 0 }
    ], 2 * 11600 - 1160 + 5800);
    const m = buildCfdiModel({
      doc: { id: 'FA-0001', kind: 'individual', saleIds: ['T-1'], uuid: 'AAAA-BBBB-CCCC', total: s.total, createdAt: '2026-11-05T12:00:00Z', rfc: 'BADA450426EK4', name: 'ADRIAN', cfdiUse: 'G03', payMethod: 'PUE', payForm: '01' },
      company, branchName: 'Centro', sales: [s], netTotal: net, sat: new Map([['a', { key: '25174700', unit: 'H87' }]])
    });
    expect(m.type).toBe('I');
    expect(m.concepts[0]).toMatchObject({ key: '25174700', unitKey: 'H87', qty: 2 });
    expect(m.concepts[1].key).toBe('01010101');
    expect(m.subtotal - m.discount + m.iva).toBe(m.total);
    expect(m.concepts.reduce((a, c) => a + c.amount - c.discount, 0) + m.iva).toBe(m.total);
    expect(m.payForm).toBe('01 Efectivo');
    expect(m.simulated).toBe(true);
  });

  it('descuenta lo devuelto de las cantidades', () => {
    const s = sale('T-2', [{ productId: 'a', name: 'Rayo', qty: 5, price: 1160, returned: 2 }], 3 * 1160);
    const m = buildCfdiModel({ doc: { id: 'FA-2', kind: 'individual', saleIds: ['T-2'], uuid: 'U', total: s.total, createdAt: '2026-11-05T12:00:00Z', rfc: 'X' }, company, branchName: 'C', sales: [s], netTotal: net });
    expect(m.concepts).toHaveLength(1);
    expect(m.concepts[0].qty).toBe(3);
  });

  it('global: receptor público en general, un concepto por ticket con su folio e información global', () => {
    const sales = [sale('T-1', [], 11600), sale('T-2', [], 23200)];
    const m = buildCfdiModel({ doc: { id: 'FA-0002', kind: 'global', saleIds: ['T-1', 'T-2'], uuid: 'U', total: 34800, createdAt: '2026-11-05T20:00:00Z', rfc: 'XAXX010101000', day: '2026-11-05' }, company, branchName: 'C', sales, netTotal: net });
    expect(m.receiver).toMatchObject({ rfc: 'XAXX010101000', name: 'PUBLICO EN GENERAL', use: 'S01 Sin efectos fiscales' });
    expect(m.concepts.map((c) => c.description)).toEqual(['Venta T-1', 'Venta T-2']);
    expect(m.concepts.every((c) => c.unitKey === 'ACT' && c.key === '01010101')).toBe(true);
    expect(m.global).toEqual({ periodicity: '01 Diario', months: 'Noviembre', year: '2026', day: '2026-11-05' });
    expect(m.concepts.reduce((a, c) => a + c.amount, 0) + m.iva).toBe(34800);
  });

  it('nota de crédito: egreso con CFDI relacionado', () => {
    const s = sale('T-1', [{ productId: 'a', name: 'Cadena', qty: 1, price: 11600, returned: 0 }], 11600);
    const m = buildCfdiModel({ doc: { id: 'FA-0003', kind: 'credit_note', saleIds: ['T-1'], uuid: 'N', total: 11600, createdAt: '2026-11-05T13:00:00Z', rfc: 'BADA450426EK4', relatedTo: 'FA-0001' }, company, branchName: 'C', sales: [s], netTotal: net, origin: { id: 'FA-0001', uuid: 'AAAA-BBBB-CCCC', kind: 'individual', name: 'ADRIAN', rfc: 'BADA450426EK4', cfdiUse: 'G03' } });
    expect(m.type).toBe('E');
    expect(m.related?.uuid).toBe('AAAA-BBBB-CCCC');
    expect(m.receiver).toMatchObject({ name: 'ADRIAN', rfc: 'BADA450426EK4' });
  });

  it('nota de crédito de una global: mismos conceptos por ticket y receptor público en general', () => {
    const sales = [sale('T-1', [], 11600), sale('T-2', [], 23200)];
    const m = buildCfdiModel({ doc: { id: 'FA-0004', kind: 'credit_note', saleIds: ['T-1', 'T-2'], uuid: 'N', total: 34800, createdAt: '2026-11-05T21:00:00Z', rfc: 'XAXX010101000', relatedTo: 'FA-0002' }, company, branchName: 'C', sales, netTotal: net,
      origin: { id: 'FA-0002', uuid: 'G', kind: 'global', name: 'PUBLICO EN GENERAL', rfc: 'XAXX010101000', day: '2026-11-05' } });
    expect(m.concepts.map((c) => c.description)).toEqual(['Venta T-1', 'Venta T-2']);
    expect(m.receiver.name).toBe('PUBLICO EN GENERAL');
    expect(m.type).toBe('E');
  });
});
