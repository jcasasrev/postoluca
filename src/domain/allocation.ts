export interface AllocTarget { id: string; balance: number; dueDate?: string }
export interface Allocation { id: string; amount: number; balanceAfter: number }

/** Distribuye un pago entre cuentas abiertas: primero las que vencen antes; sin fecha al final. */
export function allocatePayment(amount: number, targets: AllocTarget[]): { allocations: Allocation[]; unapplied: number } {
  if (!(amount > 0)) return { allocations: [], unapplied: 0 };
  const ordered = [...targets].sort((a, b) => (a.dueDate ?? '9999-12-31').localeCompare(b.dueDate ?? '9999-12-31'));
  let left = amount;
  const allocations: Allocation[] = [];
  for (const t of ordered) {
    if (left <= 0) break;
    const applied = Math.min(left, Math.max(0, t.balance));
    if (applied <= 0) continue;
    allocations.push({ id: t.id, amount: applied, balanceAfter: t.balance - applied });
    left -= applied;
  }
  return { allocations, unapplied: left };
}
