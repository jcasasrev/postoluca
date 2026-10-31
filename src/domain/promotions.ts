import { cartTotal } from './cart';
import type { CartLine, Promotion } from './types';

export interface PromotionResult {
  lines: CartLine[];
  discount: number;
  applied: string[];
  /** Partidas sobre las que recae el descuento (la promoción puede aplicar solo a algunos productos). */
  eligible: boolean[];
}

function isActive(p: Promotion, now: Date): boolean {
  const day = now.toISOString().slice(0, 10);
  return day >= p.validFrom && day <= p.validTo;
}

function inScope(p: Promotion, line: CartLine): boolean {
  return !p.productIds || p.productIds.includes(line.productId);
}

function evaluate(p: Promotion, lines: CartLine[]): { discount: number; eligible: boolean[] } {
  const none = { discount: 0, eligible: lines.map(() => false) };
  if (p.kind === 'percent') {
    const eligible = lines.map((l) => inScope(p, l));
    const base = lines.reduce((s, l, i) => s + (eligible[i] ? l.qty * l.unitPrice : 0), 0);
    return { discount: Math.round((base * (p.percent ?? 0)) / 100), eligible };
  }
  if (p.kind === 'qty') {
    const eligible = lines.map((l) => inScope(p, l));
    const qty = lines.reduce((s, l, i) => s + (eligible[i] ? l.qty : 0), 0);
    if (qty < (p.minQty ?? 1)) return none;
    const base = lines.reduce((s, l, i) => s + (eligible[i] ? l.qty * l.unitPrice : 0), 0);
    return { discount: Math.round((base * (p.percent ?? 0)) / 100), eligible };
  }
  const ids = p.productIds ?? [];
  const members = ids.map((id) => lines.find((l) => l.productId === id));
  if (!ids.length || members.some((m) => !m)) return none;
  const regular = members.reduce((s, m) => s + m!.unitPrice, 0);
  return { discount: Math.max(0, regular - (p.comboPrice ?? regular)), eligible: lines.map((l) => ids.includes(l.productId)) };
}

export function applyPromotions(lines: CartLine[], promos: Promotion[], now: Date): PromotionResult {
  let best: { id: string; discount: number; priority: number; eligible: boolean[] } | null = null;
  for (const p of promos) {
    if (!isActive(p, now)) continue;
    const e = evaluate(p, lines);
    const discount = Math.min(e.discount, cartTotal(lines));
    if (discount <= 0) continue;
    if (!best || discount > best.discount || (discount === best.discount && p.priority > best.priority)) {
      best = { id: p.id, discount, priority: p.priority, eligible: e.eligible };
    }
  }
  return { lines, discount: best?.discount ?? 0, applied: best ? [best.id] : [], eligible: best?.eligible ?? lines.map(() => false) };
}

/** Reparte un descuento entre las partidas elegibles, proporcional a su importe; la última absorbe el redondeo. */
export function allocateDiscount(lines: CartLine[], discount: number, eligible?: boolean[]): number[] {
  const ok = lines.map((_, i) => (eligible ? !!eligible[i] : true));
  const base = lines.reduce((s, l, i) => s + (ok[i] ? l.qty * l.unitPrice : 0), 0);
  if (!base || discount <= 0) return lines.map(() => 0);
  const last = ok.lastIndexOf(true);
  let left = discount;
  return lines.map((l, i) => {
    if (!ok[i]) return 0;
    if (i === last) return left;
    const share = Math.round((discount * l.qty * l.unitPrice) / base);
    left -= share;
    return share;
  });
}
