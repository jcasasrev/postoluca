import { describe, expect, it } from 'vitest';
import { returnTotal, settleExchange, validateReturn } from './returns';

const sale = {
  lines: [
    { productId: 'b1', qty: 2, price: 14900, returned: 0 },
    { productId: 'b2', qty: 1, price: 68900, returned: 1 }
  ]
};

describe('validateReturn', () => {
  it('rechaza cantidades mayores a lo vendido', () => {
    const r = validateReturn(sale, [{ productId: 'b1', qty: 3 }]);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/disponibles/);
  });
  it('rechaza una segunda devolución de una partida ya devuelta por completo', () => {
    expect(validateReturn(sale, [{ productId: 'b2', qty: 1 }]).ok).toBe(false);
  });
  it('rechaza una devolución sin piezas', () => {
    expect(validateReturn(sale, []).ok).toBe(false);
    expect(validateReturn(sale, [{ productId: 'b1', qty: 0 }]).ok).toBe(false);
  });
  it('rechaza productos que no pertenecen al ticket', () => {
    expect(validateReturn(sale, [{ productId: 'zzz', qty: 1 }]).ok).toBe(false);
  });
  it('acepta devoluciones parciales dentro de lo disponible', () => {
    expect(validateReturn(sale, [{ productId: 'b1', qty: 1 }])).toEqual({ ok: true });
  });
});

describe('returnTotal y settleExchange', () => {
  it('returnTotal suma qty por precio de lo devuelto', () => {
    expect(returnTotal(sale, [{ productId: 'b1', qty: 2 }])).toBe(29800);
  });
  it('si el cambio es más barato se devuelve la diferencia', () => {
    expect(settleExchange(29800, 10000)).toEqual({ kind: 'refund', amount: 19800 });
  });
  it('si el cambio es más caro el cliente paga la diferencia', () => {
    expect(settleExchange(10000, 29800)).toEqual({ kind: 'collect', amount: 19800 });
  });
  it('si valen lo mismo no hay movimiento de dinero', () => {
    expect(settleExchange(10000, 10000)).toEqual({ kind: 'even', amount: 0 });
  });
});
