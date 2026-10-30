import { describe, expect, it } from 'vitest';
import { canSellOnCredit } from './credit';
import { minLayawayDeposit } from './layaway';

const ok = { limit: 100000, balance: 20000, overdue: false, blocked: false };

describe('credit', () => {
  it('permite si el saldo más el monto no excede el límite', () => {
    expect(canSellOnCredit(ok, 50000)).toEqual({ ok: true });
  });
  it('rechaza por límite', () => {
    expect(canSellOnCredit(ok, 90000)).toEqual({ ok: false, reason: 'limit' });
  });
  it('rechaza por mora', () => {
    expect(canSellOnCredit({ ...ok, overdue: true }, 100).reason).toBe('overdue');
  });
  it('rechaza si el cliente está bloqueado', () => {
    expect(canSellOnCredit({ ...ok, blocked: true }, 100).reason).toBe('blocked');
  });
  it('anticipo mínimo de apartado es 20%', () => {
    expect(minLayawayDeposit(243000)).toBe(48600);
    expect(minLayawayDeposit(1001)).toBe(201);
  });
});
