import { describe, expect, it } from 'vitest';
import { addLine, cartTotal, changeQty } from './cart';
import type { Product } from './types';

const cam: Product = { id: 'b1', companyId: 'bdc', sku: 'CAM-29P', name: 'Cámara', family: 'Llantas', price: 14900 };

describe('cart', () => {
  it('agregar dos veces el mismo producto suma qty', () => {
    const lines = addLine(addLine([], cam), cam);
    expect(lines).toEqual([{ productId: 'b1', qty: 2, unitPrice: 14900 }]);
  });
  it('changeQty -1 en qty 1 elimina la línea', () => {
    expect(changeQty(addLine([], cam), 'b1', -1)).toEqual([]);
  });
  it('cartTotal suma qty por precio', () => {
    expect(cartTotal(addLine(addLine([], cam), cam))).toBe(29800);
  });
  it('no muta el arreglo original', () => {
    const base = addLine([], cam);
    addLine(base, cam);
    expect(base[0].qty).toBe(1);
  });
});
