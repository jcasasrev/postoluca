import type { Tender } from '../domain/payment';
import { repos } from './repositories';
import type { ReturnDoc } from './types';

/** Días de vigencia del saldo a favor de una devolución. */
export const CREDIT_VALID_DAYS = 30;

export const creditExpiry = (from = Date.now()): string => new Date(from + CREDIT_VALID_DAYS * 86400000).toISOString().slice(0, 10);

/** ¿El saldo sigue vigente? `expiresAt` es una fecha (AAAA-MM-DD): vale hasta el final de ese día. */
const alive = (d: ReturnDoc, now: number) => !!d.credit && d.credit.remaining > 0 && d.credit.expiresAt >= new Date(now).toISOString().slice(0, 10);

/** Devoluciones con saldo a favor disponible del cliente (misma empresa), las que vencen primero al inicio. Público en general nunca tiene. */
export async function listCredits(companyId: string, customerId: string, now = Date.now()): Promise<ReturnDoc[]> {
  if (!customerId || customerId === 'public') return [];
  const all = await repos.return.list(companyId);
  return all.filter((d) => d.credit?.customerId === customerId && alive(d, now)).sort((a, b) => a.credit!.expiresAt.localeCompare(b.credit!.expiresAt));
}

export type CreditCheck = { ok: true; used: Array<{ doc: ReturnDoc; amount: number }> } | { ok: false; error: string };

/** Valida que los pagos con saldo (`voucher`) sean del mismo cliente, estén vigentes y alcancen; suma los pagos que usan el mismo vale. */
export async function checkCredits(companyId: string, customerId: string, tenders: Tender[], now = Date.now()): Promise<CreditCheck> {
  const wanted = new Map<string, number>();
  for (const t of tenders) if (t.method === 'voucher' && t.amount > 0) wanted.set(t.voucherId ?? '', (wanted.get(t.voucherId ?? '') ?? 0) + t.amount);
  if (!wanted.size) return { ok: true, used: [] };
  if (customerId === 'public') return { ok: false, error: 'El saldo a favor solo aplica a clientes identificados.' };
  const used: Array<{ doc: ReturnDoc; amount: number }> = [];
  for (const [id, amount] of wanted) {
    const doc = await repos.return.byId(companyId, id);
    if (!doc?.credit || doc.credit.customerId !== customerId) return { ok: false, error: `La devolución ${id} no tiene saldo a favor de este cliente.` };
    if (!alive(doc, now)) return { ok: false, error: `El saldo de la devolución ${id} ya venció o se agotó.` };
    if (amount > doc.credit.remaining) return { ok: false, error: `La devolución ${id} solo tiene saldo para ${(doc.credit.remaining / 100).toFixed(2)}.` };
    used.push({ doc, amount });
  }
  return { ok: true, used };
}

/** Descuenta (o, con `sign = -1`, restituye) el saldo usado. */
export async function moveCredits(used: Array<{ doc: ReturnDoc; amount: number }>, sign: 1 | -1 = 1): Promise<void> {
  for (const u of used) {
    const credit = { ...u.doc.credit!, remaining: u.doc.credit!.remaining - sign * u.amount };
    await repos.return.save({ ...u.doc, credit });
  }
}
