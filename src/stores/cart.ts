import { create } from 'zustand';
import { addLine, changeQty } from '../domain/cart';
import type { CartLine } from '../domain/types';
import { repos } from '../data/repositories';
import type { BranchKey, ProductRecord } from '../data/types';

export interface AddContext {
  companyId: string;
  branch: BranchKey;
  allowNoStock: boolean;
}

export type AddResult =
  | { ok: true }
  | { ok: false; reason: 'stock'; available: number }
  | { ok: false; reason: 'company' };

interface CartState {
  companyId: string | null;
  lines: CartLine[];
  customerId: string;
  add(product: ProductRecord, ctx: AddContext): AddResult;
  changeQty(productId: string, delta: number, stock: number | null): AddResult;
  remove(productId: string): void;
  setCustomer(customerId: string): void;
  clear(): void;
  park(companyId: string, branch: BranchKey): Promise<string | null>;
  resume(companyId: string, pendingId: string): Promise<void>;
}

export const useCart = create<CartState>((set, get) => ({
  companyId: null,
  lines: [],
  customerId: 'public',

  add(product, ctx) {
    const { lines, companyId } = get();
    if (lines.length && companyId && companyId !== ctx.companyId) return { ok: false, reason: 'company' };
    const queued = lines.find((l) => l.productId === product.id)?.qty ?? 0;
    const available = product.stock[ctx.branch];
    if (!product.service && !ctx.allowNoStock && queued >= available) {
      return { ok: false, reason: 'stock', available };
    }
    set({ lines: addLine(lines, product), companyId: ctx.companyId });
    return { ok: true };
  },

  changeQty(productId, delta, stock) {
    const line = get().lines.find((l) => l.productId === productId);
    if (!line) return { ok: true };
    if (delta > 0 && stock !== null && line.qty + delta > stock) return { ok: false, reason: 'stock', available: stock };
    set({ lines: changeQty(get().lines, productId, delta) });
    return { ok: true };
  },

  remove: (productId) => set({ lines: get().lines.filter((l) => l.productId !== productId) }),
  setCustomer: (customerId) => set({ customerId }),
  clear: () => set({ lines: [], customerId: 'public', companyId: null }),

  async park(companyId, branch) {
    const { lines, customerId } = get();
    if (!lines.length) return null;
    const existing = await repos.pendingSale.list(companyId);
    const next = existing.reduce((m, p) => Math.max(m, Number(p.id.replace(/\D/g, '')) || 0), 0) + 1;
    const id = `PV-${String(next).padStart(4, '0')}`;
    await repos.pendingSale.save({ id, companyId, branch, createdAt: new Date().toISOString(), customerId, lines });
    get().clear();
    return id;
  },

  async resume(companyId, pendingId) {
    const pending = await repos.pendingSale.byId(companyId, pendingId);
    if (!pending) return;
    set({ lines: pending.lines, customerId: pending.customerId, companyId });
    await repos.pendingSale.remove(companyId, pendingId);
  }
}));
