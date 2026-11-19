import { create } from 'zustand';
import type { Role } from '../domain/types';
import { clearModalityFolios, seedModalityFolios } from '../data/repositories/folio.repo';
import type { BranchKey, Modality } from '../data/types';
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
    return u && typeof u.username === 'string' && typeof u.role === 'string' && typeof u.name === 'string' ? (u as User) : null;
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
  /** Usuario autenticado con varias modalidades, a la espera de elegir una. */
  pending: { user: User; modalities: Modality[] } | null;
  login(username: string, password: string): Promise<LoginOutcome>;
  selectModality(code: string): Promise<void>;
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

  async function enter(user: User, modality: Modality): Promise<void> {
    const { useCompany } = await import('./company'); // import diferido: company depende de la sesión
    await seedModalityFolios(useCompany.getState().companyId, API_BRANCH, { sale: modality.saleFolio, return: modality.returnFolio, pending: modality.pendingFolio });
    const full = { ...user, modality, permisos: await loadPermisos(user.username) };
    writeStored(full);
    set({ user: full, pending: null });
  }

  return {
    user: readStored(),
    pending: null,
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
        const modalities = await Promise.all(res.modalities.map((c) => posnbr.modalidad(c)));
        const user = apiUser(res.code, res.name);
        if (modalities.length === 1) { await enter(user, modalities[0]!); return { ok: true }; }
        set({ pending: { user, modalities } });
        return { ok: true, needsChoice: true };
      } catch (e) {
        return { ok: false, error: loginError(e) };
      }
    },
    async selectModality(code) {
      const p = get().pending;
      const m = p?.modalities.find((x) => x.code === code);
      if (p && m) await enter(p.user, m);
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
