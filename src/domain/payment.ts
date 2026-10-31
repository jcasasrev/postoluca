import { formatMoney } from './money';

export type TenderMethod = 'cash' | 'card' | 'transfer';
export interface Tender { method: TenderMethod; amount: number }

export interface PaymentValidation { ok: boolean; change: number; error?: string }

/** Valida el cobro: el cambio solo sale del efectivo; tarjeta y transferencia no pueden exceder el total. */
export function validatePayment(total: number, payments: Tender[]): PaymentValidation {
  const given = payments.filter((p) => p.amount > 0);
  if (!given.length) return { ok: false, change: 0, error: 'Captura al menos un pago.' };
  const cash = given.filter((p) => p.method === 'cash').reduce((s, p) => s + p.amount, 0);
  const nonCash = given.filter((p) => p.method !== 'cash').reduce((s, p) => s + p.amount, 0);
  if (nonCash > total) {
    return { ok: false, change: 0, error: 'El pago con tarjeta o transferencia no puede exceder el total.' };
  }
  const cashNeeded = total - nonCash;
  if (cash < cashNeeded) {
    return { ok: false, change: 0, error: `Faltan ${formatMoney(cashNeeded - cash)} para cubrir el total.` };
  }
  return { ok: true, change: cash - cashNeeded };
}
