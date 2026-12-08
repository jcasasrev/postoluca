import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { cleanDeviceName, getDevice, resetDeviceMemo, setDevice } from './device';

describe('device', () => {
  beforeEach(async () => { localStorage.clear(); resetDeviceMemo(); await db.audit.clear(); });

  it('por defecto es caja, con un nombre estable', () => {
    const d = getDevice();
    expect(d.role).toBe('caja');
    resetDeviceMemo();
    expect(getDevice().name).toBe(d.name);
  });

  it('cambiar nombre y rol queda auditado con quién autorizó', async () => {
    const before = getDevice();
    const after = await setDevice({ name: 'Tablet Piso', role: 'terminal' }, { companyId: 'bdc', user: 'Ana', authorizedBy: 'Gerente' });
    expect(after).toEqual({ name: 'Tablet Piso', role: 'terminal' });
    resetDeviceMemo();
    expect(getDevice()).toEqual(after);
    const [row] = await db.audit.toArray();
    expect(row).toMatchObject({ action: 'device.config', user: 'Ana', authorizedBy: 'Gerente', before, after });
  });

  it('el nombre queda en ASCII para viajar en un encabezado HTTP', () => {
    expect(cleanDeviceName(' Caja Peñón #2 ')).toBe('Caja Penon 2');
    expect(cleanDeviceName('x'.repeat(60))).toHaveLength(40);
  });
});
