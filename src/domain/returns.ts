import { formatMoney } from './money';

export interface ReturnableLine { productId: string; qty: number; price: number; returned: number; discount?: number }
export interface ReturnableSale { lines: ReturnableLine[] }
export interface ReturnRequest { productId: string; qty: number }

export function validateReturn(sale: ReturnableSale, requested: ReturnRequest[]): { ok: boolean; error?: string } {
  const asked = requested.filter((r) => r.qty > 0);
  if (!asked.length) return { ok: false, error: 'Selecciona al menos una pieza a devolver.' };
  for (const r of asked) {
    const line = sale.lines.find((l) => l.productId === r.productId);
    if (!line) return { ok: false, error: 'La partida no pertenece al ticket.' };
    const available = line.qty - line.returned;
    if (r.qty > available) {
      return { ok: false, error: `Solo hay ${available} ${available === 1 ? 'pieza disponible' : 'piezas disponibles'} para devolver.` };
    }
  }
  return { ok: true };
}

/** Reembolso de  piezas de una partida: precio de lista menos la parte proporcional del descuento, sin residuo al devolver todo. */
export function lineRefund(line: ReturnableLine, k: number): number {
  const d = line.discount ?? 0;
  const sofar = Math.round((d * line.returned) / line.qty);
  const after = Math.round((d * (line.returned + k)) / line.qty);
  return line.price * k - (after - sofar);
}

export function returnTotal(sale: ReturnableSale, requested: ReturnRequest[]): number {
  return requested.reduce((sum, r) => {
    const line = sale.lines.find((l) => l.productId === r.productId);
    return sum + (line && r.qty > 0 ? lineRefund(line, r.qty) : 0);
  }, 0);
}

/** Total del ticket neto de lo ya devuelto (para reportes y facturación). */
export function netTotal(sale: { total: number; lines: ReturnableLine[] }): number {
  const refunded = sale.lines.reduce((s, l) => (l.returned > 0 ? s + lineRefund({ ...l, returned: 0 }, l.returned) : s), 0);
  return sale.total - refunded;
}

export type Settlement = { kind: 'refund' | 'collect' | 'even'; amount: number };

/** Cambio de mercancía: más barato se devuelve la diferencia; más caro la paga el cliente. */
export function settleExchange(returnedValue: number, exchangeValue: number): Settlement {
  if (exchangeValue < returnedValue) return { kind: 'refund', amount: returnedValue - exchangeValue };
  if (exchangeValue > returnedValue) return { kind: 'collect', amount: exchangeValue - returnedValue };
  return { kind: 'even', amount: 0 };
}

export const describeSettlement = (s: Settlement): string =>
  s.kind === 'refund' ? `Reembolso ${formatMoney(s.amount)}` : s.kind === 'collect' ? `Cobrar ${formatMoney(s.amount)}` : 'Sin diferencia';
