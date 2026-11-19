import type { Role } from './types';

export type Permission =
  | 'manual_discount' | 'cancel_sale' | 'return_sale' | 'cash_difference' | 'cash_movement'
  | 'exceed_credit' | 'unlock_credit' | 'sell_on_credit' | 'fiscal_config' | 'consolidated_report'
  | 'reprint_ticket' | 'open_drawer' | 'sell_without_stock' | 'view_audit' | 'view_expected_cash'
  | 'manage_transfers' | 'adjust_inventory';


const MATRIX: Record<Permission, Role[]> = {
  manual_discount: ['admin', 'store_manager', 'supervisor'],
  cancel_sale: ['admin', 'store_manager', 'supervisor'],
  return_sale: ['admin', 'store_manager', 'supervisor'],
  cash_difference: ['admin', 'store_manager', 'supervisor'],
  cash_movement: ['admin', 'supervisor'],
  exceed_credit: ['admin', 'supervisor'],
  unlock_credit: ['admin', 'supervisor'],
  sell_on_credit: ['admin', 'store_manager', 'supervisor'],
  fiscal_config: ['admin'],
  consolidated_report: ['admin'],
  reprint_ticket: ['admin', 'supervisor'],
  open_drawer: ['admin', 'supervisor'],
  sell_without_stock: ['admin', 'store_manager', 'supervisor'],
  view_audit: ['admin', 'auditor'],
  view_expected_cash: ['admin', 'store_manager', 'supervisor'],
  manage_transfers: ['admin', 'store_manager', 'warehouse', 'supervisor'],
  adjust_inventory: ['admin', 'store_manager', 'warehouse', 'supervisor']
};

/** Claves de permiso del backend (`GET /permisos/:kous/:koop`). */
export const PERMISO_PEDIDOS = 'ST000001'; // registrar pedidos internos a otra bodega
/** Claves que se consultan al iniciar sesión (ampliable). */
export const PERMISOS_SESION = [PERMISO_PEDIDOS] as const;

export function can(role: Role, permission: Permission): boolean {
  return MATRIX[permission].includes(role);
}
