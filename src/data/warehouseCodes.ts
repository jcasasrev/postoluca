import { catalogSource } from '../api';
import type { BranchKey } from './types';

/**
 * Sucursal (KOSU) y bodega (KOBO) de un almacén. Un código «KOSU/KOBO» (bodega del backend, de `GET /bodegas/`) se usa tal cual;
 * la sucursal activa usa la de la modalidad del usuario; el otro almacén local (demostración) se configura en `VITE_POS_SURTIDORA_KOSU/KOBO`.
 */
export function warehouseCodes(branch: BranchKey | string, active: BranchKey): { kosu: string; kobo: string } {
  const m = /^([^/]+)\/([^/]+)$/.exec(branch);
  if (m) return { kosu: m[1], kobo: m[2] };
  if (branch === active) { const { kosu, kobo } = catalogSource(); return { kosu, kobo }; }
  return {
    kosu: (import.meta.env.VITE_POS_SURTIDORA_KOSU as string) || '101',
    kobo: (import.meta.env.VITE_POS_SURTIDORA_KOBO as string) || '102'
  };
}
