import { describe, expect, it } from 'vitest';
import { applyPromotions } from './promotions';
import { splitIva } from './money';
import { cartTotal } from './cart';
import type { CartLine, Promotion } from './types';

const now = new Date('2026-10-23T12:00:00');
const lines: CartLine[] = [{ productId: 'b1', qty: 2, unitPrice: 10000 }];
const base = { stackable: false as const, validFrom: '2026-10-01', validTo: '2026-10-31', priority: 1 };
const tenPct: Promotion = { ...base, id: 'p10', title: '10%', kind: 'percent', percent: 10 };
const qty20: Promotion = { ...base, id: 'q20', title: '2+ al 20%', kind: 'qty', productIds: ['b1'], minQty: 2, percent: 20 };

describe('promotions', () => {
  it('una promoción vencida no se aplica', () => {
    const r = applyPromotions(lines, [{ ...tenPct, validTo: '2026-10-22' }], now);
    expect(r.discount).toBe(0);
    expect(r.applied).toEqual([]);
  });
  it('entre dos aplicables gana la de mayor descuento (no acumulables)', () => {
    const r = applyPromotions(lines, [tenPct, qty20], now);
    expect(r.applied).toEqual(['q20']);
    expect(r.discount).toBe(4000);
  });
  it('la oferta por cantidad no aplica bajo el mínimo', () => {
    const r = applyPromotions([{ productId: 'b1', qty: 1, unitPrice: 10000 }], [qty20], now);
    expect(r.discount).toBe(0);
  });
  it('combo descuenta la diferencia contra el precio del combo', () => {
    const combo: Promotion = { ...base, id: 'c1', title: 'Combo', kind: 'combo', productIds: ['a', 'b'], comboPrice: 15000 };
    const r = applyPromotions([{ productId: 'a', qty: 1, unitPrice: 10000 }, { productId: 'b', qty: 1, unitPrice: 8000 }], [combo], now);
    expect(r.discount).toBe(3000);
  });
  it('el IVA se calcula sobre el total ya descontado', () => {
    const r = applyPromotions(lines, [tenPct], now);
    expect(splitIva(cartTotal(lines) - r.discount).iva).toBe(splitIva(18000).iva);
  });
});

import { allocateDiscount } from './promotions';

describe('allocateDiscount', () => {
  it('reparte el descuento entre las partidas proporcional a su importe y suma exacto', () => {
    const l: CartLine[] = [{ productId: 'a', qty: 1, unitPrice: 30000 }, { productId: 'b', qty: 2, unitPrice: 35000 }];
    const shares = allocateDiscount(l, 10000);
    expect(shares.reduce((s, n) => s + n, 0)).toBe(10000);
    expect(shares[0]).toBe(3000);
    expect(shares[1]).toBe(7000);
  });
  it('sin descuento todas las partidas quedan en cero', () => {
    expect(allocateDiscount([{ productId: 'a', qty: 1, unitPrice: 100 }], 0)).toEqual([0]);
  });
});
