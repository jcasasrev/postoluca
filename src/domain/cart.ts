import type { CartLine, Product } from './types';

export function addLine(lines: CartLine[], product: Product): CartLine[] {
  const found = lines.some((l) => l.productId === product.id);
  if (found) return lines.map((l) => (l.productId === product.id ? { ...l, qty: l.qty + 1 } : l));
  return [...lines, { productId: product.id, qty: 1, unitPrice: product.price }];
}

export function changeQty(lines: CartLine[], productId: string, delta: number): CartLine[] {
  return lines
    .map((l) => (l.productId === productId ? { ...l, qty: l.qty + delta } : l))
    .filter((l) => l.qty > 0);
}

export function cartTotal(lines: CartLine[]): number {
  return lines.reduce((sum, l) => sum + l.qty * l.unitPrice, 0);
}

export function cartCount(lines: CartLine[]): number {
  return lines.reduce((sum, l) => sum + l.qty, 0);
}
