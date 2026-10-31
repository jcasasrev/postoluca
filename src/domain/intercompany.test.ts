import { describe, expect, it } from 'vitest';
import { eliminationFor, mapProduct, opTotals, type IcOp } from './intercompany';

const MAP = [{ bdc: 'b2', rlr: 'r1' }, { bdc: 'b4', rlr: 'r6' }];
const op = (o: Partial<IcOp>): IcOp => ({
  id: 'IC-1', sellerId: 'bdc', buyerId: 'rlr', status: 'en_transito', createdAt: '2026-10-23T10:00:00.000Z',
  lines: [{ productId: 'b2', sku: 'CAD-SH10', name: 'Cadena', qty: 10, unitPrice: 68900, shipped: 10, received: 4 }], ...o
});

describe('mapProduct', () => {
  it('traduce el producto del vendedor al del comprador y viceversa', () => {
    expect(mapProduct(MAP, 'bdc', 'b2', 'rlr')).toBe('r1');
    expect(mapProduct(MAP, 'rlr', 'r6', 'bdc')).toBe('b4');
  });
  it('devuelve undefined si no hay mapeo', () => {
    expect(mapProduct(MAP, 'bdc', 'b10', 'rlr')).toBeUndefined();
  });
});

describe('opTotals', () => {
  it('calcula total, surtido, recibido y pendiente', () => {
    expect(opTotals(op({}))).toEqual({ total: 689000, pieces: 10, shipped: 10, received: 4, pending: 6 });
  });
});

describe('eliminationFor', () => {
  it('elimina las ventas intercompany ya documentadas y excluye los borradores', () => {
    const ops = [op({ id: 'A' }), op({ id: 'B', status: 'borrador' }), op({ id: 'C', status: 'autorizada' })];
    expect(eliminationFor(ops)).toBe(1378000);
  });
  it('sin operaciones no elimina nada', () => {
    expect(eliminationFor([])).toBe(0);
  });
});
