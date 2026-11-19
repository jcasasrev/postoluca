import { describe, expect, it } from 'vitest';
import { hasStock } from './availability';

describe('hasStock', () => {
  it('con stock en la bodega indicada es visible', () => {
    expect(hasStock({ stock: { principal: 3, alterno: 0 } }, 'principal')).toBe(true);
  });
  it('sin stock en esa bodega (aunque haya en otra) se considera agotado', () => {
    expect(hasStock({ stock: { principal: 0, alterno: 5 } }, 'principal')).toBe(false);
    expect(hasStock({ stock: {} }, 'principal')).toBe(false);
  });
  it('un servicio nunca se considera agotado', () => {
    expect(hasStock({ service: true, stock: { principal: 0 } }, 'principal')).toBe(true);
  });
});
