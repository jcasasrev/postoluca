import { monotonicFactory } from 'ulid';
import { db } from './db';

/**
 * Identidad de este equipo para la impresión compartida (AGENTS.md §8.1 y §8.5): varias terminales de la tienda
 * imprimen en la impresora de la PC de caja.
 * - `name`: aparece en la bitácora del servicio de impresión (`X-Terminal`).
 * - `role`: `caja` controla el cajón de dinero; `terminal` (tablet, celular, PC de piso) imprime pero nunca abre el cajón.
 * Vive en este navegador; cambiarlo requiere autorización y queda auditado.
 */
export type DeviceRole = 'caja' | 'terminal';
export interface DeviceConfig { name: string; role: DeviceRole }

const NAME_KEY = 'pos.device.name';
const ROLE_KEY = 'pos.device.role';
const ulid = monotonicFactory();

const read = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* sin storage: vale para esta sesión */ } };

/**
 * Nombre limpio: el mismo filtro que aplica el servicio (letras sin acento, números, espacio, punto y guion; máx. 40).
 * Sin acentos porque viaja en un encabezado HTTP, que solo admite ASCII.
 */
export const cleanDeviceName = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w .-]/g, '').trim().slice(0, 40);

let memo: DeviceConfig | null = null;

export function getDevice(): DeviceConfig {
  if (memo) return memo;
  let name = cleanDeviceName(read(NAME_KEY) ?? '');
  if (!name) {
    name = `Equipo-${Math.random().toString(16).slice(2, 6).toUpperCase()}`;
    write(NAME_KEY, name);
  }
  const role: DeviceRole = read(ROLE_KEY) === 'terminal' ? 'terminal' : 'caja';
  memo = { name, role };
  return memo;
}

/** Cambia nombre y rol del equipo y lo registra en auditoría con quién lo autorizó. */
export async function setDevice(next: DeviceConfig, ctx: { companyId: string; user: string; authorizedBy: string }): Promise<DeviceConfig> {
  const before = getDevice();
  const after: DeviceConfig = { name: cleanDeviceName(next.name) || before.name, role: next.role === 'terminal' ? 'terminal' : 'caja' };
  write(NAME_KEY, after.name);
  write(ROLE_KEY, after.role);
  memo = after;
  await db.audit.add({
    id: ulid(), companyId: ctx.companyId, at: new Date().toISOString(), user: ctx.user, action: 'device.config',
    entity: `device:${after.name}`, before, after, reason: '', authorizedBy: ctx.authorizedBy
  });
  return after;
}

/** Solo pruebas: olvida el valor en memoria para releer localStorage. */
export const resetDeviceMemo = () => { memo = null; };
