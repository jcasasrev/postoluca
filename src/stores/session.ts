import { create } from 'zustand';
import type { Role } from '../domain/types';
import { clearModalityFolios, seedModalityFolios } from '../data/repositories/folio.repo';
import type { BranchKey, Modality, Turno } from '../data/types';
import type { ModalidadOpcion } from '../api/posnbr';
import { useCart } from './cart';
import { PERMISOS_SESION } from '../domain/permissions';

export const MANAGER_PIN = '1234';
const SESSION_KEY = 'rodada.pos.session';

export interface User {
  username: string;
  name: string;
  initials: string;
  role: Role;
  roleLabel: string;
  access: string;
  branch: BranchKey;
  /** Modalidad elegida al iniciar sesión (api): define sucursal, bodega, caja y folios. */
  modality?: Modality;
  /** Permisos del backend por clave (api): consultados al iniciar sesión; lo no consultado o fallido cuenta como sin permiso. */
  permisos?: Record<string, boolean>;
  /** Turno elegido al iniciar sesión (api): su id viaja como `turno` en ventas, pagos, devoluciones y corte. */
  turno?: Turno;
}

/** ¿El usuario tiene el permiso de backend `clave`? Sin consulta = no (falla cerrado). */
export const tienePermiso = (user: Pick<User, 'permisos'> | null | undefined, clave: string): boolean => user?.permisos?.[clave] === true;

const ACCOUNTS: Record<string, User & { password: string }> = {
  admin: {
    username: 'admin', password: 'admin123', name: 'Ana Martínez', initials: 'AM', role: 'admin',
    roleLabel: 'Administradora', access: 'Administración', branch: 'principal'
  },
  cajero01: {
    username: 'cajero01', password: '1234', name: 'Carlos Méndez', initials: 'CM', role: 'cashier',
    roleLabel: 'Cajero', access: 'Caja', branch: 'alterno'
  }
};

/** Con el backend real la sucursal local es una sola clave: la sucursal real viene de la modalidad. */
const API_BRANCH: BranchKey = 'principal';

function readStored(): User | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    const u = raw ? (JSON.parse(raw) as Partial<User>) : null;
    if (!u || typeof u.username !== 'string' || typeof u.role !== 'string' || typeof u.name !== 'string') return null;
    // Sesión del backend guardada antes de elegir turno: se vuelve a iniciar sesión para elegirlo.
    if (u.modality && !u.turno?.id) return null;
    return u as User;
  } catch {
    return null;
  }
}

function writeStored(user: User | null): void {
  try {
    if (user) sessionStorage.setItem(SESSION_KEY, JSON.stringify(user));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* sessionStorage no disponible */
  }
}

const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';

const titleCase = (name: string) => name.toLowerCase().replace(/(^|\s)(\p{L})/gu, (_m, sp: string, c: string) => sp + c.toUpperCase());

/**
 * El login del backend no devuelve rol ni empresa: la sesión entra como cajero. Los permisos sensibles piden el PIN de gerente.
 * Pendiente de backend: perfil/rol reales del usuario.
 */
const apiUser = (code: string, name: string): User => ({
  username: code, name: titleCase(name), initials: initialsOf(name), role: 'cashier', roleLabel: 'Cajero', access: 'Caja', branch: API_BRANCH
});

export type LoginOutcome = { ok: true; needsChoice?: boolean } | { ok: false; error: string };

const BAD_CREDENTIALS = 'Usuario o contraseña incorrectos. Revisa los datos e inténtalo de nuevo.';

function loginError(e: unknown): string {
  const kind = (e as { kind?: string } | null)?.kind;
  if (kind === 'network') return 'Sin conexión con el servidor. Iniciar sesión requiere conexión.';
  if (kind === 'server') return 'El servidor no pudo validar tu acceso. Inténtalo de nuevo en un momento.';
  if (kind === 'client' && e instanceof Error) return e.message;
  return 'No se pudo iniciar sesión. Inténtalo de nuevo.';
}

interface SessionState {
  user: User | null;
  /** Credenciales ya validadas (api) con sus modalidades, a la espera de elegir modalidad y turno en el formulario. */
  pending: {
    user: User;
    /** Modalidades asignadas al usuario, ya resueltas (sucursal, bodega, caja). La primera es la que se propone por defecto. */
    modalities: Modality[];
    /** Las demás modalidades de `GET /lista-modalidades/`, para cambiar si hace falta; se resuelven al entrar. Vacía si la lista falló. */
    others: ModalidadOpcion[];
  } | null;
  /** Turnos del backend (`GET /turnos/`) para el formulario de inicio de sesión; no dependen del usuario. */
  turnos: Turno[];
  /** Mensaje si no se pudieron cargar los turnos. */
  turnosError: string | null;
  loadTurnos(): Promise<void>;
  /** Valida credenciales. En api no entra: deja `pending` con las modalidades del usuario (luego `enterWith`). */
  login(username: string, password: string): Promise<LoginOutcome>;
  /** Entra con la modalidad y el turno elegidos; false si alguno no está en las listas. Lanza si una modalidad de la lista general no se puede usar. */
  enterWith(modalityCode: string, turnoId: string): Promise<boolean>;
  /** Olvida las credenciales validadas (al editar usuario o contraseña). */
  cancelPending(): void;
  logout(): void;
  authorize(pin: string): boolean;
  /** Vuelve a consultar los permisos del backend (al rehidratar la sesión); en silencio si no hay conexión. */
  refreshPermisos(): Promise<void>;
}

export const useSession = create<SessionState>((set, get) => {
  /** Fija la sesión con la modalidad: siembra los folios de venta y devolución de esa caja. */
  /** Consulta los permisos del funcionario; los que fallan por red conservan el último valor conocido (o quedan sin permiso). */
  async function loadPermisos(code: string, previous?: Record<string, boolean>): Promise<Record<string, boolean>> {
    const { posnbr } = await import('../api');
    const out: Record<string, boolean> = { ...previous };
    const res = await Promise.allSettled(PERMISOS_SESION.map(async (k) => [k, await posnbr.permiso(code, k)] as const));
    for (const r of res) if (r.status === 'fulfilled') out[r.value[0]] = r.value[1];
    return out;
  }

  async function enter(user: User, modality: Modality, turno: Turno): Promise<void> {
    const { useCompany } = await import('./company'); // import diferido: company depende de la sesión
    await seedModalityFolios(useCompany.getState().companyId, API_BRANCH, { sale: modality.saleFolio, return: modality.returnFolio, pending: modality.pendingFolio });
    const full = { ...user, modality, turno, permisos: await loadPermisos(user.username) };
    writeStored(full);
    set({ user: full, pending: null });
  }

  return {
    user: readStored(),
    pending: null,
    turnos: [],
    turnosError: null,
    async loadTurnos() {
      const { posnbr } = await import('../api');
      try {
        const turnos = await posnbr.turnos();
        set({ turnos, turnosError: turnos.length ? null : 'No hay turnos configurados en el servidor. Pide a la administración que los dé de alta.' });
      } catch (e) {
        set({ turnosError: `No se pudieron cargar los turnos. ${loginError(e)}` });
      }
    },
    async login(username, password) {
      const { API_MODE, posnbr } = await import('../api'); // import diferido: api depende de la sesión
      if (API_MODE !== 'api') {
        const account = ACCOUNTS[username.trim().toLowerCase()];
        if (!account || account.password !== password) return { ok: false, error: BAD_CREDENTIALS };
        const { password: _password, ...user } = account;
        writeStored(user);
        set({ user, pending: null });
        return { ok: true };
      }
      try {
        const res = await posnbr.login(username.trim(), password);
        if (!res) return { ok: false, error: BAD_CREDENTIALS };
        if (!res.modalities.length) return { ok: false, error: 'Tu usuario no tiene una modalidad asignada. Pide a la administración que la configure.' };
        // La lista general es opcional: si falla (o el endpoint aún no existe) se entra solo con las modalidades del usuario.
        const [modalities, lista] = await Promise.all([
          Promise.all(res.modalities.map((c) => posnbr.modalidad(c))),
          posnbr.listaModalidades().catch((): ModalidadOpcion[] => [])
        ]);
        const own = new Set(modalities.map((m) => m.code));
        set({ pending: { user: apiUser(res.code, res.name), modalities, others: lista.filter((o) => !own.has(o.code)) } });
        return { ok: true, needsChoice: true };
      } catch (e) {
        return { ok: false, error: loginError(e) };
      }
    },
    async enterWith(modalityCode, turnoId) {
      const p = get().pending;
      const t = get().turnos.find((x) => x.id === turnoId);
      if (!p || !t) return false;
      let m = p.modalities.find((x) => x.code === modalityCode);
      if (!m && p.others.some((x) => x.code === modalityCode)) {
        // Modalidad distinta a la asignada: se consulta su sucursal, bodega y caja (lanza ApiError con el motivo si no sirve).
        const { posnbr } = await import('../api');
        m = await posnbr.modalidad(modalityCode);
      }
      if (!m) return false;
      await enter(p.user, m, t);
      return true;
    },
    cancelPending: () => set({ pending: null }),
    logout() {
      useCart.getState().clear(); // el ticket en curso se descarta al cerrar sesión
      clearModalityFolios();
      writeStored(null);
      set({ user: null, pending: null });
    },
    async refreshPermisos() {
      const u = get().user;
      if (!u?.modality) return; // sin modalidad = cuenta de demostración (mock): sin backend
      const permisos = await loadPermisos(u.username, u.permisos);
      const next = { ...get().user!, permisos };
      writeStored(next);
      set({ user: next });
    },
    authorize: (pin) => pin === MANAGER_PIN
  };
});

export const DEMO_ACCOUNTS = Object.values(ACCOUNTS).map(({ username, password, name, initials, access }) => ({
  username, password, name, initials, access
}));
