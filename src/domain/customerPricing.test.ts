import { describe, expect, it } from 'vitest';
import { listPriceFor, parseEquation, priceListLabel, unitPriceFor } from './customerPricing';

const p = { price: 10000, wholesale: 8000 };

describe('unitPriceFor', () => {
  it('público y sin cliente usan el precio público', () => {
    expect(unitPriceFor(p)).toBe(10000);
    expect(unitPriceFor(p, { type: 'publico' })).toBe(10000);
  });
  it('taller descuenta su porcentaje del precio público y redondea al centavo', () => {
    expect(unitPriceFor(p, { type: 'taller', workshopDiscount: 15 })).toBe(8500);
    expect(unitPriceFor({ price: 14900 }, { type: 'taller', workshopDiscount: 15 })).toBe(12665);
    expect(unitPriceFor({ price: 999 }, { type: 'taller', workshopDiscount: 33.3 })).toBe(666);
  });
  it('taller: un artículo fuera de la lista no lleva descuento ni precio de lista; mayoreo y público ignoran el indicador', () => {
    const t = { type: 'taller' as const, workshopDiscount: 15 };
    expect(unitPriceFor(p, t, undefined, false)).toBe(10000);
    expect(listPriceFor(p, t, false)).toBeUndefined();
    expect(unitPriceFor(p, t, undefined, true)).toBe(8500);
    expect(listPriceFor(p, t, true)).toBe(10000);
    expect(unitPriceFor(p, { type: 'publico' }, undefined, false)).toBe(10000);
  });
  it('taller con descuento 0, negativo o mayor a 100 queda acotado', () => {
    expect(unitPriceFor(p, { type: 'taller', workshopDiscount: 0 })).toBe(10000);
    expect(unitPriceFor(p, { type: 'taller', workshopDiscount: -5 })).toBe(10000);
    expect(unitPriceFor(p, { type: 'taller', workshopDiscount: 150 })).toBe(0);
  });
  it('mayoreo usa el precio de mayoreo y, sin él, el público', () => {
    expect(unitPriceFor(p, { type: 'mayoreo' })).toBe(8000);
    expect(unitPriceFor({ price: 10000 }, { type: 'mayoreo' })).toBe(10000);
    expect(unitPriceFor({ price: 10000, wholesale: 0 }, { type: 'mayoreo' })).toBe(10000);
  });
  it('etiqueta de lista', () => {
    expect(priceListLabel({ type: 'taller', workshopDiscount: 15 })).toBe('Taller −15%');
    expect(priceListLabel({ type: 'mayoreo' })).toBe('Mayoreo');
    expect(priceListLabel({ type: 'publico' })).toBe('');
  });
});

describe('ecuación de mayoreo', () => {
  it('parseEquation ignora relleno, mayúsculas y el sufijo #n', () => {
    expect(parseEquation('pp01ud*0.85#1      ')).toEqual({ kind: 'public', factor: 0.85 });
    expect(parseEquation(' PP01UD*DESIMPOR#1')).toEqual({ kind: 'wholesale', field: 'desimpor' });
    expect(parseEquation('pp01ud*fabrica#1')).toEqual({ kind: 'wholesale', field: 'fabrica' });
    expect(parseEquation('pp01ud*llaycam#1')).toEqual({ kind: 'wholesale', field: 'llaycam' });
  });
  it('desnal, pp01ud#1, vacío y basura = mayoreo tal cual', () => {
    for (const v of ['pp01ud*desnal#1', 'pp01ud#1', '', '   ', null, undefined, 'otra*cosa', 'pp01ud*0#1']) expect(parseEquation(v as string)).toBeUndefined();
  });

  const may = { type: 'mayoreo' as const, factors: { desimpor: 0.9, fabrica: 0.8, llaycam: 0.85 } };
  it('público × literal; mayoreo × factor del cliente; otro = mayoreo', () => {
    expect(unitPriceFor({ price: 10000, wholesale: 8000, priceRule: { kind: 'public', factor: 0.85 } }, may)).toBe(8500);
    expect(unitPriceFor({ price: 10000, wholesale: 8000, priceRule: { kind: 'wholesale', field: 'desimpor' } }, may)).toBe(7200);
    expect(unitPriceFor({ price: 10000, wholesale: 8000, priceRule: { kind: 'wholesale', field: 'fabrica' } }, may)).toBe(6400);
    expect(unitPriceFor({ price: 10000, wholesale: 8000, priceRule: { kind: 'wholesale', field: 'llaycam' } }, may)).toBe(6800);
    expect(unitPriceFor({ price: 10000, wholesale: 8000 }, may)).toBe(8000);
  });
  it('factor 0 o ausente cobra mayoreo sin multiplicar; sin mayoreo la base es el público', () => {
    const rule = { kind: 'wholesale' as const, field: 'fabrica' as const };
    expect(unitPriceFor({ price: 10000, wholesale: 8000, priceRule: rule }, { type: 'mayoreo', factors: { fabrica: 0 } })).toBe(8000);
    expect(unitPriceFor({ price: 10000, wholesale: 8000, priceRule: rule }, { type: 'mayoreo' })).toBe(8000);
    expect(unitPriceFor({ price: 10000, priceRule: rule }, may)).toBe(8000);
  });
  it('solo aplica a mayoreo: público y taller ignoran la ecuación', () => {
    const p = { price: 10000, wholesale: 8000, priceRule: { kind: 'public' as const, factor: 0.5 } };
    expect(unitPriceFor(p, { type: 'publico' })).toBe(10000);
    expect(unitPriceFor(p, { type: 'taller', workshopDiscount: 10 })).toBe(9000);
  });
});

describe('oferta especial de mayoreo', () => {
  const prod = { price: 9700, wholesale: 9681, priceRule: { kind: 'wholesale', field: 'llaycam' } as const };
  it('gana a la ecuación en mayoreo', () => {
    expect(unitPriceFor(prod, { type: 'mayoreo', factors: { llaycam: 0.79 } }, 5500)).toBe(5500);
    expect(unitPriceFor(prod, { type: 'mayoreo', factors: { llaycam: 0.79 } }, null)).toBe(Math.round(9681 * 0.79));
  });
});

describe('precio especial de taller', () => {
  it('reemplaza el precio y anula el descuento del cliente, incluso fuera de la lista; sin rotular', () => {
    const t = { type: 'taller' as const, workshopDiscount: 15 };
    expect(unitPriceFor({ price: 10000 }, t, 6000)).toBe(6000);
    expect(unitPriceFor({ price: 10000 }, t, 6000, false)).toBe(6000);
    expect(listPriceFor({ price: 10000 }, t, true, 6000)).toBeUndefined();
    expect(unitPriceFor({ price: 10000 }, t, null)).toBe(8500);
  });
});

describe('oferta especial de público', () => {
  const prod = { price: 9700, wholesale: 9681 };
  it('reemplaza el precio público sin cliente o con cliente de público; sin oferta cobra la lista', () => {
    expect(unitPriceFor(prod, null, 7400)).toBe(7400);
    expect(unitPriceFor(prod, { type: 'publico' }, 7400)).toBe(7400);
    expect(unitPriceFor(prod, null, null)).toBe(9700);
    expect(unitPriceFor(prod, null, 0)).toBe(9700);
    expect(listPriceFor(prod, null)).toBeUndefined();
  });
});
