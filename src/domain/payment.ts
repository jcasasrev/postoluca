import { formatMoney } from './money';

export type TenderMethod = 'cash' | 'card' | 'transfer';
/** `bank` = institución bancaria de la tarjeta (obligatoria con tarjeta); `reference` = folio/autorización de la terminal o clave de rastreo. */
/** `voucher` = saldo a favor de una devolución del mismo cliente (`voucherId` = folio de la devolución); no mueve efectivo ni da cambio. */
export interface Tender { method: TenderMethod | 'voucher'; amount: number; bank?: string; reference?: string; voucherId?: string }

/** Instituciones bancarias para cobros con tarjeta; el valor enviado al servidor es el nombre. */
export const BANKS = [
  'BBVA', 'Banamex', 'Santander', 'Banorte', 'HSBC', 'Scotiabank', 'Inbursa', 'BanBajío', 'Banregio', 'Afirme',
  'Banco Azteca', 'American Express', 'Otro'
] as const;

export interface PaymentValidation { ok: boolean; change: number; error?: string }

/** Valida el cobro: el cambio solo sale del efectivo; tarjeta y transferencia no pueden exceder el total. */
export function validatePayment(total: number, payments: Tender[]): PaymentValidation {
  const given = payments.filter((p) => p.amount > 0);
  if (!given.length) return { ok: false, change: 0, error: 'Captura al menos un pago.' };
  if (given.some((p) => p.method === 'voucher' && !p.voucherId)) return { ok: false, change: 0, error: 'Selecciona la devolución con saldo a favor.' };
  if (given.some((p) => p.method === 'card' && !p.bank)) return { ok: false, change: 0, error: 'Selecciona la institución bancaria de la tarjeta.' };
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
