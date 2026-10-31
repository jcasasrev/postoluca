import { describe, expect, it } from 'vitest';
import { applyPromotions, allocateDiscount } from './promotions';
import { lineRefund, netTotal } from './returns';
import { summarize, topProducts, type ReportSale } from './reports';
import type { CartLine, Promotion } from './types';

const now = new Date('2026-10-23T12:00:00');
const base = { stackable: false as const, validFrom: '2026-10-01', validTo: '2026-10-31', priority: 1 };

describe('promoción de un solo producto', () => {
  const lines: CartLine[] = [{ productId: 'p', qty: 1, unitPrice: 82000 }, { productId: 'q', qty: 1, unitPrice: 68900 }];
  const promo: Promotion = { ...base, id: 'only-p', title: 'p -20%', kind: 'percent', percent: 20, productIds: ['p'] };

  it('applyPromotions indica qué partidas reciben el descuento', () => {
    const r = applyPromotions(lines, [promo], now);
    expect(r.discount).toBe(16400);
    expect(r.eligible).toEqual([true, false]);
  });

  it('allocateDiscount con máscara solo reparte entre las partidas elegibles', () => {
    expect(allocateDiscount(lines, 16400, [true, false])).toEqual([16400, 0]);
  });
});

describe('descuento por partida en devoluciones', () => {
  const line = { productId: 'p', qty: 3, price: 10000, returned: 0, discount: 100 };

  it('devolver todo reembolsa exactamente lo pagado, sin residuo de redondeo', () => {
    const parts = [lineRefund(line, 1), lineRefund({ ...line, returned: 1 }, 1), lineRefund({ ...line, returned: 2 }, 1)];
    expect(parts.reduce((s, n) => s + n, 0)).toBe(3 * 10000 - 100);
  });

  it('netTotal descuenta lo ya devuelto del total del ticket', () => {
    expect(netTotal({ total: 29900, lines: [{ ...line, returned: 3 }] })).toBe(0);
    expect(netTotal({ total: 29900, lines: [{ ...line, returned: 1 }] })).toBe(29900 - lineRefund(line, 1));
  });
});

const mk = (o: Partial<ReportSale> & { id: string }): ReportSale => ({
  companyId: 'bdc', branch: 'principal', createdAt: '2026-10-23T12:00:00.000Z', total: 10000, method: 'cash', status: 'Pendiente', lines: [], ...o
});

describe('ventas netas de devoluciones', () => {
  it('summarize resta lo devuelto y topProducts usa el importe con descuento', () => {
    const s = mk({ id: 'r', total: 20000, lines: [{ productId: 'p', name: 'P', qty: 2, price: 10000, returned: 1, discount: 0 }] });
    expect(summarize([s]).total).toBe(10000);
    const d = mk({ id: 'd', total: 9000, lines: [{ productId: 'p', name: 'P', qty: 1, price: 10000, returned: 0, discount: 1000 }] });
    expect(topProducts([d], 1)[0].revenue).toBe(9000);
  });
});
