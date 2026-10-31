import { formatMoney } from './money';

export interface ReturnableLine { productId: string; qty: number; price: number; returned: number }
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

export function returnTotal(sale: ReturnableSale, requested: ReturnRequest[]): number {
  return requested.reduce((sum, r) => {
    const line = sale.lines.find((l) => l.productId === r.productId);
    return sum + (line ? line.price * Math.max(0, r.qty) : 0);
  }, 0);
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
