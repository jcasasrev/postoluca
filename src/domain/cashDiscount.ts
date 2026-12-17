/**
 * Descuento por pago en efectivo o débito (`GET /descuentoefv/`): es general (no por producto) y solo aplica a la familia BICI.
 * Al agregar una bici al ticket se pregunta la forma de pago; si es efectivo/débito, la partida guarda el % y se cobra con descuento.
 */
export const CASH_DISCOUNT_FAMILY = 'BICI';

export const isCashDiscountFamily = (p: { family?: string; familyCode?: string }): boolean =>
  [p.familyCode, p.family].some((v) => (v ?? '').trim().toUpperCase() === CASH_DISCOUNT_FAMILY);

/** Precio en centavos con el % de descuento por efectivo/débito; sin % (o ≤ 0) se devuelve igual. */
export function applyCashDiscount(unit: number, pct?: number): number {
  if (!pct || !(pct > 0)) return unit;
  return Math.max(0, Math.round(unit * (1 - Math.min(100, pct) / 100)));
}
