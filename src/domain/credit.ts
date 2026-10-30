export interface CreditProfile {
  limit: number;
  balance: number;
  overdue: boolean;
  blocked: boolean;
}

export type CreditDenial = 'limit' | 'overdue' | 'blocked';

export function canSellOnCredit(c: CreditProfile, amount: number): { ok: boolean; reason?: CreditDenial } {
  if (c.blocked) return { ok: false, reason: 'blocked' };
  if (c.overdue) return { ok: false, reason: 'overdue' };
  if (c.balance + amount > c.limit) return { ok: false, reason: 'limit' };
  return { ok: true };
}
