import { describe, expect, it } from 'vitest';
import { dailySeries, exportCsv, filterSales, salesByPayment, summarize, topProducts, type ReportSale } from './reports';

const day = '2026-10-23';
const mk = (o: Partial<ReportSale> & { id: string }): ReportSale => ({
  companyId: 'bdc', branch: 'principal', createdAt: `${day}T12:00:00.000Z`, total: 10000, method: 'cash', status: 'Pendiente', lines: [], ...o
});

const sales: ReportSale[] = [
  mk({ id: '1', total: 100000, method: 'cash' }),
  mk({ id: '2', total: 50000, method: 'card' }),
  mk({ id: '3', total: 30000, method: 'transfer' }),
  mk({ id: '4', total: 20000, method: 'credit' }),
  mk({ id: '5', total: 90000, method: 'mixed', payments: [{ method: 'cash', amount: 40000 }, { method: 'card', amount: 50000 }] }),
  mk({ id: '6', total: 99999, method: 'cash', status: 'Cancelado' }),
  mk({ id: '7', total: 5000, companyId: 'rlr' }),
  mk({ id: '8', total: 7000, branch: 'alterno' }),
  mk({ id: '9', total: 8000, createdAt: '2026-10-22T12:00:00.000Z' })
];

describe('filterSales', () => {
  it('filtra por empresa, sucursal y día', () => {
    const r = filterSales(sales, { companyId: 'bdc', branch: 'principal', day });
    expect(r.map((s) => s.id)).toEqual(['1', '2', '3', '4', '5', '6']);
  });
});

describe('summarize', () => {
  it('excluye cancelados y calcula tickets, promedio e IVA incluido', () => {
    const r = summarize(filterSales(sales, { companyId: 'bdc', branch: 'principal', day }));
    expect(r.total).toBe(290000);
    expect(r.tickets).toBe(5);
    expect(r.average).toBe(58000);
    expect(r.cancelled).toBe(1);
    expect(r.iva).toBe(Math.round(290000 - 290000 / 1.16));
  });
  it('sin ventas todo es cero (sin dividir entre cero)', () => {
    expect(summarize([])).toEqual({ total: 0, tickets: 0, average: 0, iva: 0, cancelled: 0 });
  });
});

describe('salesByPayment', () => {
  const scoped = filterSales(sales, { companyId: 'bdc', branch: 'principal', day });
  it('reparte el pago mixto por forma y la suma iguala el total vendido', () => {
    const r = salesByPayment(scoped);
    expect(r).toEqual({ cash: 140000, card: 100000, transfer: 30000, credit: 20000, voucher: 0, caja: 0 });
    expect(r.cash + r.card + r.transfer + r.credit).toBe(summarize(scoped).total);
  });
});

describe('topProducts', () => {
  const withLines = [
    mk({ id: 'a', lines: [{ productId: 'p1', name: 'Cámara', qty: 2, price: 10000 }, { productId: 'p2', name: 'Casco', qty: 1, price: 50000 }] }),
    mk({ id: 'b', lines: [{ productId: 'p1', name: 'Cámara', qty: 1, price: 10000 }, { productId: '', name: 'Mostrador', qty: 1, price: 99999 }] }),
    mk({ id: 'c', status: 'Cancelado', lines: [{ productId: 'p3', name: 'Cancelado', qty: 9, price: 99999 }] })
  ];
  it('ordena por ingreso, agrupa por producto y excluye cancelados y partidas sin producto', () => {
    expect(topProducts(withLines, 5)).toEqual([
      { name: 'Casco', units: 1, revenue: 50000 },
      { name: 'Cámara', units: 3, revenue: 30000 }
    ]);
  });
  it('respeta el límite n', () => {
    expect(topProducts(withLines, 1)).toHaveLength(1);
  });
});

describe('dailySeries', () => {
  it('devuelve 14 puntos: 13 de historial y hoy al final', () => {
    const history = Array.from({ length: 20 }, (_, i) => (i + 1) * 100);
    const r = dailySeries(5555, history);
    expect(r).toHaveLength(14);
    expect(r.at(-1)).toBe(5555);
    expect(r[0]).toBe(800);
  });
  it('con historial corto no inventa días', () => {
    expect(dailySeries(10, [1, 2])).toEqual([1, 2, 10]);
  });
});

describe('exportCsv', () => {
  it('escapa comas, comillas y saltos de línea', () => {
    expect(exportCsv([['a,b', 'c"d', 'e\nf', 'ok']])).toBe('"a,b","c""d","e\nf",ok');
  });
  it('une filas con salto de línea', () => {
    expect(exportCsv([['x', '1'], ['y', '2']])).toBe('x,1\ny,2');
  });
});

describe('salesByPayment con ventas enviadas a caja', () => {
  it('las ventas sin cobrar van a su propio renglón, no a efectivo', () => {
    const r = salesByPayment([mk({ id: 'k', method: 'caja', total: 50000 })]);
    expect(r).toMatchObject({ cash: 0, caja: 50000 });
  });
});
