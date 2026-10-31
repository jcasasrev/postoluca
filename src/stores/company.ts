import { create } from 'zustand';
import { repos } from '../data/repositories';
import type { BranchKey, Company } from '../data/types';
import { useCart } from './cart';
import { useSession } from './session';

interface CompanyState {
  companyId: string;
  companies: Company[];
  load(): Promise<void>;
  switchCompany(id: string): Promise<{ ok: boolean; reason?: 'shift_open' | 'unknown' }>;
}

export const activeBranchKey = (): BranchKey => useSession.getState().user?.branch ?? 'principal';

export const useCompany = create<CompanyState>((set, get) => ({
  companyId: 'bdc',
  companies: [],
  async load() {
    set({ companies: await repos.company.list() });
  },
  async switchCompany(id) {
    if (!get().companies.length) await get().load();
    if (!get().companies.some((c) => c.id === id)) return { ok: false, reason: 'unknown' };
    if (id === get().companyId) return { ok: true };
    const shift = await repos.shift.get(get().companyId, activeBranchKey());
    if (shift?.open) return { ok: false, reason: 'shift_open' };
    useCart.getState().clear(); // un ticket no puede viajar a otra empresa
    set({ companyId: id });
    return { ok: true };
  }
}));

export function currentCompany(): Company | undefined {
  const { companies, companyId } = useCompany.getState();
  return companies.find((c) => c.id === companyId);
}
