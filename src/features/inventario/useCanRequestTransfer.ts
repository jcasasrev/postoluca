import { API_MODE } from '../../api';
import { can, PERMISO_PEDIDOS } from '../../domain/permissions';
import { tienePermiso, useSession } from '../../stores/session';

/** ¿Puede registrar pedidos a otra bodega? Con el backend real lo decide el permiso ST000001; en demostración, el rol (`manage_transfers`). */
export function useCanRequestTransfer(): boolean {
  const user = useSession((s) => s.user);
  if (!user) return false;
  return API_MODE === 'api' ? tienePermiso(user, PERMISO_PEDIDOS) : can(user.role, 'manage_transfers');
}

export const REQUEST_DENIED = 'Requiere el permiso ST000001 (pedidos internos)';
