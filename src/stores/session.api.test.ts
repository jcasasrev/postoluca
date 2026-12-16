import { beforeEach, describe, expect, it, vi } from 'vitest';
import { seedIfEmpty } from '../data/seed';
import { db } from '../data/db';
import { repos } from '../data/repositories';
import { ApiError } from '../api/errors';

const posnbr = vi.hoisted(() => ({ login: vi.fn(), modalidad: vi.fn(), permiso: vi.fn(), turnos: vi.fn(), listaModalidades: vi.fn() }));
vi.mock('../api', () => ({ API_MODE: 'api', posnbr, catalogSource: () => ({}), setToken: () => {} }));

import { useSession } from './session';

const TURNOS = [{ id: '1', name: 'TURNO 1' }, { id: '2', name: 'TURNO 2' }];
const mod = (code: string, caja: string) => ({ code, kosu: '101', kobo: '101', register: caja, saleFolio: `X${caja}V000100`, returnFolio: `X${caja}D000010` });

beforeEach(async () => {
  await seedIfEmpty();
  await db.folios.clear();
  useSession.getState().logout();
  posnbr.login.mockReset();
  posnbr.modalidad.mockReset();
  posnbr.permiso.mockReset();
  posnbr.permiso.mockResolvedValue(false);
  posnbr.turnos.mockReset();
  posnbr.turnos.mockResolvedValue(TURNOS);
  posnbr.listaModalidades.mockReset();
  posnbr.listaModalidades.mockResolvedValue([]);
});

describe('login contra el backend', () => {
  it('login valida y deja las modalidades sin entrar; enterWith con modalidad y turno fija sucursal, bodega, caja, turno y folios', async () => {
    posnbr.login.mockResolvedValue({ code: 'JCR', name: 'JAVIER CASAS REVELES', modalities: ['TID01'] });
    posnbr.modalidad.mockResolvedValue(mod('TID01', '01'));
    await useSession.getState().loadTurnos();
    const r = await useSession.getState().login(' JCR ', 'QUERY');
    expect(r).toEqual({ ok: true, needsChoice: true });
    expect(posnbr.login).toHaveBeenCalledWith('JCR', 'QUERY');
    expect(useSession.getState().user).toBeNull();
    expect(useSession.getState().pending?.modalities.map((m) => m.code)).toEqual(['TID01']);
    expect(await useSession.getState().enterWith('TID01', '2')).toBe(true);
    expect(useSession.getState().pending).toBeNull();
    const u = useSession.getState().user!;
    expect(u.turno).toEqual({ id: '2', name: 'TURNO 2' });
    expect(u).toMatchObject({ username: 'JCR', name: 'Javier Casas Reveles', initials: 'JC', role: 'cashier' });
    expect(u.modality).toMatchObject({ kosu: '101', kobo: '101', register: '01' });
    expect(await repos.folio.peek('bdc', u.branch, 'sale')).toBe('X01V000100');
  });

  it('credenciales incorrectas (sin filas) no abren sesión', async () => {
    posnbr.login.mockResolvedValue(null);
    const r = await useSession.getState().login('JCR', 'MAL');
    expect(r).toMatchObject({ ok: false, error: expect.stringMatching(/incorrectos/) });
    expect(useSession.getState().user).toBeNull();
  });

  it('con varias modalidades entra con la elegida', async () => {
    posnbr.login.mockResolvedValue({ code: 'JCR', name: 'JCR', modalities: ['TID01', 'TID02'] });
    posnbr.modalidad.mockImplementation(async (c: string) => mod(c, c === 'TID01' ? '01' : '02'));
    await useSession.getState().loadTurnos();
    expect(await useSession.getState().login('JCR', 'QUERY')).toEqual({ ok: true, needsChoice: true });
    expect(useSession.getState().pending?.modalities).toHaveLength(2);
    expect(await useSession.getState().enterWith('TID02', '1')).toBe(true);
    expect(useSession.getState().user).toMatchObject({ modality: { register: '02' }, turno: { id: '1' } });
    expect(useSession.getState().pending).toBeNull();
  });

  it('la lista general agrega las demás modalidades; si falla, se entra solo con las del usuario', async () => {
    posnbr.login.mockResolvedValue({ code: 'JCR', name: 'JCR', modalities: ['TID01'] });
    posnbr.modalidad.mockImplementation(async (c: string) => mod(c, c === 'TID01' ? '01' : '05'));
    posnbr.listaModalidades.mockResolvedValue([{ code: 'TID01' }, { code: 'TI005' }]);
    await useSession.getState().loadTurnos();
    await useSession.getState().login('JCR', 'QUERY');
    expect(useSession.getState().pending).toMatchObject({ modalities: [{ code: 'TID01' }], others: [{ code: 'TI005' }] });
    expect(await useSession.getState().enterWith('TI005', '1')).toBe(true);
    expect(useSession.getState().user).toMatchObject({ modality: { code: 'TI005', register: '05' } });

    useSession.getState().logout();
    posnbr.listaModalidades.mockRejectedValue(new ApiError('client', 'x', 404));
    expect(await useSession.getState().login('JCR', 'QUERY')).toEqual({ ok: true, needsChoice: true });
    expect(useSession.getState().pending).toMatchObject({ modalities: [{ code: 'TID01' }], others: [] });
  });

  it('una modalidad o un turno que no están en las listas no abren sesión; sin credenciales validadas tampoco', async () => {
    posnbr.login.mockResolvedValue({ code: 'JCR', name: 'JCR', modalities: ['TID01'] });
    posnbr.modalidad.mockResolvedValue(mod('TID01', '01'));
    await useSession.getState().loadTurnos();
    expect(await useSession.getState().enterWith('TID01', '1')).toBe(false); // aún no se validaron las credenciales
    await useSession.getState().login('JCR', 'QUERY');
    expect(await useSession.getState().enterWith('TID01', '9')).toBe(false);
    expect(await useSession.getState().enterWith('TID99', '1')).toBe(false);
    expect(useSession.getState().user).toBeNull();
    useSession.getState().cancelPending(); // al editar usuario o contraseña
    expect(useSession.getState().pending).toBeNull();
  });

  it('loadTurnos llena la lista; vacía o con /turnos/ caído deja un mensaje', async () => {
    await useSession.getState().loadTurnos();
    expect(useSession.getState()).toMatchObject({ turnos: TURNOS, turnosError: null });
    posnbr.turnos.mockResolvedValue([]);
    await useSession.getState().loadTurnos();
    expect(useSession.getState().turnosError).toMatch(/No hay turnos/);
    posnbr.turnos.mockRejectedValue(new ApiError('network', 'x'));
    await useSession.getState().loadTurnos();
    expect(useSession.getState().turnosError).toMatch(/conexión/i);
  });

  it('errores del servidor y de red muestran un mensaje claro, no el de credenciales', async () => {
    posnbr.login.mockRejectedValue(new ApiError('server', 'x', 500));
    expect(await useSession.getState().login('JCR', 'QUERY')).toMatchObject({ ok: false, error: expect.stringMatching(/servidor/i) });
    posnbr.login.mockRejectedValue(new ApiError('network', 'x'));
    expect(await useSession.getState().login('JCR', 'QUERY')).toMatchObject({ ok: false, error: expect.stringMatching(/conexión/i) });
  });

  it('cerrar sesión limpia usuario y modalidad pendiente', async () => {
    posnbr.login.mockResolvedValue({ code: 'JCR', name: 'JCR', modalities: ['TID01'] });
    posnbr.modalidad.mockResolvedValue(mod('TID01', '01'));
    await useSession.getState().login('JCR', 'QUERY');
    useSession.getState().logout();
    expect(useSession.getState().user).toBeNull();
  });
});

describe('permisos del funcionario (ST000001)', () => {
  const enterAs = async () => {
    posnbr.login.mockResolvedValue({ code: 'JCR', name: 'JCR', modalities: ['TID01'] });
    posnbr.modalidad.mockResolvedValue(mod('TID01', '01'));
    await useSession.getState().loadTurnos();
    await useSession.getState().login('JCR', 'QUERY');
    await useSession.getState().enterWith('TID01', '1');
  };

  it('al iniciar sesión consulta ST000001 con el código del usuario y lo guarda', async () => {
    posnbr.permiso.mockResolvedValue(true);
    await enterAs();
    expect(posnbr.permiso).toHaveBeenCalledWith('JCR', 'ST000001');
    expect(useSession.getState().user?.permisos).toEqual({ ST000001: true });
  });

  it('sin permiso o con la consulta caída queda sin permiso (falla cerrado)', async () => {
    posnbr.permiso.mockRejectedValue(new ApiError('network', 'Sin conexión'));
    await enterAs();
    expect(useSession.getState().user?.permisos?.ST000001).toBeUndefined();
  });

  it('al refrescar con la red caída conserva el último valor conocido', async () => {
    posnbr.permiso.mockResolvedValue(true);
    await enterAs();
    posnbr.permiso.mockRejectedValue(new ApiError('network', 'Sin conexión'));
    await useSession.getState().refreshPermisos();
    expect(useSession.getState().user?.permisos?.ST000001).toBe(true);
    posnbr.permiso.mockResolvedValue(false);
    await useSession.getState().refreshPermisos();
    expect(useSession.getState().user?.permisos?.ST000001).toBe(false);
  });
});
