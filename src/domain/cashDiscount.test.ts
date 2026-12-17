import { describe, expect, it } from 'vitest';
import { mapDescuentoEfv } from '../api/posnbr';
import { applyCashDiscount, isCashDiscountFamily } from './cashDiscount';

describe('descuento por efectivo/débito', () => {
  it('solo la familia BICI (por código o por nombre)', () => {
    expect(isCashDiscountFamily({ family: 'Bicicletas', familyCode: 'BICI' })).toBe(true);
    expect(isCashDiscountFamily({ family: ' bici ' })).toBe(true);
    expect(isCashDiscountFamily({ family: 'Refacciones', familyCode: 'REF' })).toBe(false);
    expect(isCashDiscountFamily({ family: 'BICICLETAS' })).toBe(false);
  });

  it('aplica el % en centavos y sin % deja el precio', () => {
    expect(applyCashDiscount(10000, 10)).toBe(9000);
    expect(applyCashDiscount(999, 5)).toBe(949);
    expect(applyCashDiscount(10000, 0)).toBe(10000);
    expect(applyCashDiscount(10000, undefined)).toBe(10000);
  });

  it('lee el % de varias formas de respuesta; 0 si no hay', () => {
    expect(mapDescuentoEfv({ success: true, descuentoefv: [{ DESCUENTO: 10 }] })).toBe(10);
    expect(mapDescuentoEfv({ success: true, descuento: '7.5' })).toBe(7.5);
    expect(mapDescuentoEfv([{ PORCENTAJE: 5 }])).toBe(5);
    expect(mapDescuentoEfv(12)).toBe(12);
    expect(mapDescuentoEfv({ success: true, data: [{ VALOR: 0 }] })).toBe(0);
    expect(mapDescuentoEfv({ success: true, descuentoefv: [] })).toBe(0);
    expect(() => mapDescuentoEfv({ success: false })).toThrow();
  });
});
