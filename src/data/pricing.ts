import { cartTotal } from '../domain/cart';
import { allocateDiscount, applyPromotions } from '../domain/promotions';
import type { CartLine } from '../domain/types';
import { repos } from './repositories';

export interface PricedCart { gross: number; discount: number; total: number; applied: string[]; shares: number[] }

/** Total del carrito con la mejor promoción vigente de la empresa (no acumulables). */
export async function priceCart(companyId: string, lines: CartLine[], now = new Date()): Promise<PricedCart> {
  const promos = await repos.promotion.list(companyId);
  const { discount, applied, eligible } = applyPromotions(lines, promos, now);
  const gross = cartTotal(lines);
  return { gross, discount, total: gross - discount, applied, shares: allocateDiscount(lines, discount, eligible) };
}
