import { can } from '../../domain/permissions';
import { activeBranchKey, useCompany } from '../../stores/company';
import type { Branch } from '../../data/types';
import { useSession, type User } from '../../stores/session';
import { useShift } from '../../stores/shift';
import { VENDER_SIN_EXISTENCIA } from './saleMode';

/** Sucursal activa con los datos reales de la modalidad (sucursal y caja del backend) cuando el usuario la tiene. */
export function branchOf(base: Branch | undefined, user: Pick<User, 'name' | 'modality'>): Branch | undefined {
  const m = user.modality;
  return base && m ? { ...base, name: `Sucursal ${m.kosu}`, register: `Caja ${m.register}`, cashier: user.name } : base;
}

/** Contexto operativo de la caja activa: empresa, sucursal, cajero y turno. */
export function useSaleContext() {
  const user = useSession((s) => s.user)!;
  const { companyId, companies } = useCompany();
  const shift = useShift((s) => s.shift);
  const branchKey = activeBranchKey();
  const company = companies.find((c) => c.id === companyId)!;
  const base = company?.branches.find((b) => b.key === branchKey);
  const branch = branchOf(base, user);
  return {
    user, companyId, company, branchKey, branch, shift,
    // La variable de entorno habilita a todos; si está apagada decide el permiso del rol.
    allowNoStock: VENDER_SIN_EXISTENCIA || can(user.role, 'sell_without_stock')
  };
}
