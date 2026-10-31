import { create } from 'zustand';
import type { Role } from '../domain/types';
import type { BranchKey } from '../data/types';
import { useCart } from './cart';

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
}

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

function readStored(): User | null {
  try {
    const name = sessionStorage.getItem(SESSION_KEY);
    const account = name ? ACCOUNTS[name] : undefined;
    if (!account) return null;
    const { password: _password, ...user } = account;
    return user;
  } catch {
    return null;
  }
}

function writeStored(username: string | null): void {
  try {
    if (username) sessionStorage.setItem(SESSION_KEY, username);
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* sessionStorage no disponible */
  }
}

interface SessionState {
  user: User | null;
  login(username: string, password: string): { ok: boolean; error?: string };
  logout(): void;
  authorize(pin: string): boolean;
}

export const useSession = create<SessionState>((set) => ({
  user: readStored(),
  login(username, password) {
    const account = ACCOUNTS[username.trim().toLowerCase()];
    if (!account || account.password !== password) {
      return { ok: false, error: 'Usuario o contraseña incorrectos. Revisa los datos e inténtalo de nuevo.' };
    }
    const { password: _password, ...user } = account;
    writeStored(user.username);
    set({ user });
    return { ok: true };
  },
  logout() {
    useCart.getState().clear(); // el ticket en curso se descarta al cerrar sesión
    writeStored(null);
    set({ user: null });
  },
  authorize: (pin) => pin === MANAGER_PIN
}));

export const DEMO_ACCOUNTS = Object.values(ACCOUNTS).map(({ username, password, name, initials, access }) => ({
  username, password, name, initials, access
}));
