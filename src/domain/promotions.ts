import { cartTotal } from './cart';
import type { CartLine, Promotion } from './types';

export interface PromotionResult {
  lines: CartLine[];
  discount: number;
  applied: string[];
}

function isActive(p: Promotion, now: Date): boolean {
  const day = now.toISOString().slice(0, 10);
  return day >= p.validFrom && day <= p.validTo;
}

function inScope(p: Promotion, line: CartLine): boolean {
  return !p.productIds || p.productIds.includes(line.productId);
}

function discountFor(p: Promotion, lines: CartLine[]): number {
  if (p.kind === 'percent') {
    const base = lines.filter((l) => inScope(p, l)).reduce((s, l) => s + l.qty * l.unitPrice, 0);
    return Math.round((base * (p.percent ?? 0)) / 100);
  }
  if (p.kind === 'qty') {
    const scoped = lines.filter((l) => inScope(p, l));
    const qty = scoped.reduce((s, l) => s + l.qty, 0);
    if (qty < (p.minQty ?? 1)) return 0;
    return Math.round((scoped.reduce((s, l) => s + l.qty * l.unitPrice, 0) * (p.percent ?? 0)) / 100);
  }
  const ids = p.productIds ?? [];
  const members = ids.map((id) => lines.find((l) => l.productId === id));
  if (!ids.length || members.some((m) => !m)) return 0;
  const regular = members.reduce((s, m) => s + m!.unitPrice, 0);
  return Math.max(0, regular - (p.comboPrice ?? regular));
}

export function applyPromotions(lines: CartLine[], promos: Promotion[], now: Date): PromotionResult {
  let best: { id: string; discount: number; priority: number } | null = null;
  for (const p of promos) {
    if (!isActive(p, now)) continue;
    const discount = Math.min(discountFor(p, lines), cartTotal(lines));
    if (discount <= 0) continue;
    if (!best || discount > best.discount || (discount === best.discount && p.priority > best.priority)) {
      best = { id: p.id, discount, priority: p.priority };
    }
  }
  return { lines, discount: best?.discount ?? 0, applied: best ? [best.id] : [] };
}

/** Reparte un descuento entre las partidas proporcional a su importe; la última absorbe el redondeo. */
export function allocateDiscount(lines: CartLine[], discount: number): number[] {
  const gross = cartTotal(lines);
  if (!gross || discount <= 0) return lines.map(() => 0);
  let left = discount;
  return lines.map((l, i) => {
    if (i === lines.length - 1) return left;
    const share = Math.round((discount * l.qty * l.unitPrice) / gross);
    left -= share;
    return share;
  });
}
