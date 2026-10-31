import { useEffect, useMemo, useState } from 'react';
import { repos } from '../../data/repositories';
import type { PromotionRecord } from '../../data/types';
import { cartTotal } from '../../domain/cart';
import { applyPromotions } from '../../domain/promotions';
import { useCart } from '../../stores/cart';
import { useSaleContext } from './useSaleContext';

/** Totales del ticket con la mejor promoción vigente; coincide con data/pricing.priceCart que usa el servicio. */
export function useCartTotals() {
  const { companyId } = useSaleContext();
  const lines = useCart((s) => s.lines);
  const [promos, setPromos] = useState<PromotionRecord[]>([]);

  useEffect(() => {
    let alive = true;
    void repos.promotion.list(companyId).then((p) => alive && setPromos(p));
    return () => { alive = false; };
  }, [companyId]);

  return useMemo(() => {
    const gross = cartTotal(lines);
    const { discount, applied } = applyPromotions(lines, promos, new Date());
    return { gross, discount, total: gross - discount, applied, promos };
  }, [lines, promos]);
}
