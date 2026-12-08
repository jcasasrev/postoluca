import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seedIfEmpty } from '../../data/seed';

const posnbr = vi.hoisted(() => ({ login: vi.fn(), modalidad: vi.fn(), permiso: vi.fn(), turnos: vi.fn() }));
vi.mock('../../api', () => ({ API_MODE: 'api', posnbr, catalogSource: () => ({}), setToken: () => {} }));

import { useSession } from '../../stores/session';
import { Login } from './Login';

const mod = (code: string, caja: string) => ({ code, kosu: '101', kobo: '101', register: caja, saleFolio: `X${caja}V000100`, returnFolio: `X${caja}D000010` });

beforeEach(async () => {
  await seedIfEmpty();
  useSession.getState().logout();
  useSession.setState({ turnos: [], turnosError: null });
  posnbr.login.mockReset().mockResolvedValue({ code: 'JCR', name: 'JCR', modalities: ['TID01', 'TID02'] });
  posnbr.modalidad.mockReset().mockImplementation(async (c: string) => mod(c, c === 'TID01' ? '01' : '02'));
  posnbr.permiso.mockReset().mockResolvedValue(false);
  posnbr.turnos.mockReset().mockResolvedValue([{ id: '1', name: 'TURNO 1' }, { id: '2', name: 'TURNO 2' }]);
});
let root: Root | null = null;
let host: HTMLDivElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const render = async (el: ReactElement) => { host = document.body.appendChild(document.createElement('div')); root = createRoot(host); await act(async () => { root!.render(el); }); };
async function waitFor(check: () => void, timeout = 2000) {
  const end = Date.now() + timeout;
  for (;;) {
    try { check(); return; } catch (e) { if (Date.now() > end) throw e; }
    await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
  }
}
/** Cambia el valor de un input/select como lo haría el usuario (React escucha el evento nativo). */
function change(el: Element, value: string) {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  act(() => { Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value); el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true })); });
}
const blur = (el: Element) => act(() => { el.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); });
const click = async (el: Element) => { await act(async () => { (el as HTMLElement).click(); }); };
const submitBtn = () => [...document.querySelectorAll('button')].find((b) => /Entrar a caja/.test(b.textContent ?? ''))!;
const alertText = () => document.querySelector('[role=alert]')?.textContent ?? '';

const sel = (id: string) => document.getElementById(id) as HTMLSelectElement;
const options = (id: string) => [...sel(id).options].map((o) => o.textContent);

describe('Login en una sola pantalla (api)', () => {
  it('turnos al abrir, modalidades al salir de la contraseña, y entra con ambos elegidos', async () => {
    await render(<Login />);
    await waitFor(() => expect(options('loginTurno')).toEqual(['Elige tu turno', 'TURNO 1', 'TURNO 2']));
    expect(sel('loginModality').disabled).toBe(true);

    change(document.getElementById('loginUser')!, 'JCR');
    change(document.getElementById('loginPassword')!, 'QUERY');
    blur(document.getElementById('loginPassword')!);
    await waitFor(() => expect(sel('loginModality').disabled).toBe(false));
    expect(options('loginModality')).toEqual(['Elige tu modalidad', 'TID01 · Caja 01 · Suc. 101', 'TID02 · Caja 02 · Suc. 101']);

    // Sin turno no entra y lo indica
    change(sel('loginModality'), 'TID02');
    await click(submitBtn());
    expect(alertText()).toMatch(/turno/);
    expect(useSession.getState().user).toBeNull();

    change(sel('loginTurno'), '2');
    await click(submitBtn());
    await waitFor(() => expect(useSession.getState().user).toMatchObject({ modality: { code: 'TID02' }, turno: { id: '2', name: 'TURNO 2' } }));
    expect(posnbr.login).toHaveBeenCalledTimes(1); // la validación del blur se reutiliza al entrar
  });

  it('con una sola modalidad queda elegida; editar la contraseña la vacía', async () => {
    posnbr.login.mockResolvedValue({ code: 'JCR', name: 'JCR', modalities: ['TID01'] });
    await render(<Login />);
    change(document.getElementById('loginUser')!, 'JCR');
    change(document.getElementById('loginPassword')!, 'QUERY');
    blur(document.getElementById('loginPassword')!);
    await waitFor(() => expect(sel('loginModality').value).toBe('TID01'));
    change(document.getElementById('loginPassword')!, 'QUERYX');
    expect(sel('loginModality').disabled).toBe(true);
    expect(useSession.getState().pending).toBeNull();
  });

  it('credenciales incorrectas al salir de la contraseña muestran el error', async () => {
    posnbr.login.mockResolvedValue(null);
    await render(<Login />);
    change(document.getElementById('loginUser')!, 'JCR');
    change(document.getElementById('loginPassword')!, 'MAL');
    blur(document.getElementById('loginPassword')!);
    await waitFor(() => expect(alertText()).toMatch(/incorrectos/));
    expect(sel('loginModality').disabled).toBe(true);
  });
});
