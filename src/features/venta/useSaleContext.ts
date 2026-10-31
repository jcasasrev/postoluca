import { can } from '../../domain/permissions';
import { activeBranchKey, useCompany } from '../../stores/company';
import { useSession } from '../../stores/session';
import { useShift } from '../../stores/shift';

/** Contexto operativo de la caja activa: empresa, sucursal, cajero y turno. */
export function useSaleContext() {
  const user = useSession((s) => s.user)!;
  const { companyId, companies } = useCompany();
  const shift = useShift((s) => s.shift);
  const branchKey = activeBranchKey();
  const company = companies.find((c) => c.id === companyId)!;
  const branch = company?.branches.find((b) => b.key === branchKey);
  return {
    user, companyId, company, branchKey, branch, shift,
    allowNoStock: can(user.role, 'sell_without_stock')
  };
}
