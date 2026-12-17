import { create } from 'zustand';
import { addLine, changeQty } from '../domain/cart';
import { applyCashDiscount } from '../domain/cashDiscount';
import { listPriceFor, unitPriceFor, type PricingCustomer } from '../domain/customerPricing';
import { refreshCustomer } from '../data/customerRefresh';
import type { CartLine } from '../domain/types';
import { parkPending } from '../data/pendingSales';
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
  /** Lista de precio del cliente activo (null = público). */
  pricing: PricingCustomer | null;
  /** Ofertas especiales de mayoreo de esta nota por producto, en centavos (null = consultado, sin oferta). */
  specials: Record<string, number | null>;
  /** Cliente de taller: producto → ¿está en la lista de artículos con descuento? (ausente = aún no consultado). */
  workshopItems: Record<string, boolean>;
  /** `cashDiscount`: % por pago en efectivo/débito (familia BICI); solo cuenta al crear la partida, si ya existe conserva el suyo. */
  add(product: ProductRecord, ctx: AddContext, cashDiscount?: number): AddResult;
  changeQty(productId: string, delta: number, stock: number | null): AddResult;
  remove(productId: string): void;
  setCustomer(customerId: string): void;
  /** Elige al cliente, lo vuelve a consultar al backend y reprecia el ticket con su lista. */
  selectCustomer(companyId: string, customerId: string): Promise<void>;
  /** Reconsulta al cliente activo (cada nota) y reprecia; devuelve true si algún precio cambió. */
  syncPricing(companyId: string, refresh: boolean): Promise<boolean>;
  clear(): void;
  park(companyId: string, branch: BranchKey): Promise<string | null>;
  resume(companyId: string, pendingId: string): Promise<void>;
  /** Carga partidas y cliente en el ticket (venta pendiente recuperada) y las reprecia con la lista del cliente. */
  load(companyId: string, customerId: string, lines: CartLine[]): Promise<void>;
}

/** Consulta la oferta especial de cada producto (mayoreo: DM_MAY; público: DM_PUB; taller: DM_TAL); sin red o con error no devuelve nada (se conserva lo conocido). */
async function fetchSpecials(ids: string[], kind: 'mayoreo' | 'publico' | 'taller'): Promise<Record<string, number | null>> {
  const out: Record<string, number | null> = {};
  if (!ids.length) return out;
  try {
    const { API_MODE, posnbr } = await import('../api'); // import diferido: api depende de la sesión
    if (API_MODE !== 'api' || !navigator.onLine) return out;
    await Promise.all(ids.map(async (id) => {
      try { out[id] = await (kind === 'mayoreo' ? posnbr.especialMayoreo(id) : kind === 'taller' ? posnbr.especialTaller(id) : posnbr.especialPublico(id)); } catch { /* sin respuesta: sigue la lista */ }
    }));
  } catch { /* sin api */ }
  return out;
}

/** Consulta si cada producto está en la lista de artículos de taller; sin red o con error no devuelve nada (sigue el descuento del cliente). */
async function fetchWorkshopItems(ids: string[]): Promise<Record<string, boolean>> {
  const out: Record<string, boolean> = {};
  if (!ids.length) return out;
  try {
    const { API_MODE, posnbr } = await import('../api');
    if (API_MODE !== 'api' || !navigator.onLine) return out;
    await Promise.all(ids.map(async (id) => {
      try { out[id] = await posnbr.articuloTaller(id); } catch { /* sin respuesta */ }
    }));
  } catch { /* sin api */ }
  return out;
}

/**
 * Precio de la partida: el de la lista del cliente y, si se aceptó el pago en efectivo/débito (BICI), menos ese %.
 * Con descuento por efectivo el precio «antes» (tachado y `precioLista`) es el de la lista sin ese descuento.
 */
function linePrice(product: ProductRecord, pricing: PricingCustomer | null, special: number | null | undefined, allowed: boolean | undefined, cashDiscount?: number): { unit: number; list?: number } {
  const base = unitPriceFor(product, pricing, special, allowed);
  const list = listPriceFor(product, pricing, allowed, special);
  const unit = applyCashDiscount(base, cashDiscount);
  return { unit, list: unit < base ? list ?? base : list };
}

export const useCart = create<CartState>((set, get) => ({
  companyId: null,
  lines: [],
  customerId: 'public',
  pricing: null,
  specials: {},
  workshopItems: {},

  add(product, ctx, cashDiscount) {
    const { lines, companyId } = get();
    if (lines.length && companyId && companyId !== ctx.companyId) return { ok: false, reason: 'company' };
    const queued = lines.find((l) => l.productId === product.id)?.qty ?? 0;
    const available = product.stock[ctx.branch];
    if (!product.service && !ctx.allowNoStock && queued >= available) {
      return { ok: false, reason: 'stock', available };
    }
    const { pricing, specials, workshopItems } = get();
    const allowed = workshopItems[product.id];
    const price = linePrice(product, pricing, specials[product.id], allowed, cashDiscount);
    set({ lines: addLine(lines, product, price.unit, price.list, cashDiscount), companyId: ctx.companyId });
    // La oferta especial (mayoreo/público) o la elegibilidad de taller de este producto aún no se conoce; se consulta y se reprecia la partida.
    const unknown = specials[product.id] === undefined || (pricing?.type === 'taller' && allowed === undefined);
    if (unknown) void get().syncPricing(ctx.companyId, false);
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
  setCustomer: (customerId) => set({ customerId, specials: {}, workshopItems: {} }),
  clear: () => set({ lines: [], customerId: 'public', pricing: null, specials: {}, workshopItems: {}, companyId: null }),

  async selectCustomer(companyId, customerId) {
    set({ customerId, specials: {}, workshopItems: {} });
    await get().syncPricing(companyId, true);
  },

  async syncPricing(companyId, refresh) {
    const id = get().customerId;
    let customer = await repos.customer.byId(companyId, id);
    if (refresh && id !== 'public' && customer) {
      const { API_MODE, posnbr } = await import('../api'); // import diferido: api depende de la sesión
      if (API_MODE === 'api' && navigator.onLine) customer = await refreshCustomer(posnbr, companyId, id);
    }
    if (get().customerId !== id) return false; // el cajero cambió de cliente mientras se consultaba
    const pricing: PricingCustomer | null = customer?.type ? { type: customer.type, workshopDiscount: customer.workshopDiscount, factors: customer.factors } : null;
    let specials = get().specials;
    // Oferta especial por producto (mayoreo: DM_MAY; público: DM_PUB; taller: DM_TAL): se consulta en cada nota (refresh) o solo lo que aún no se conoce.
    const spIds = get().lines.map((l) => l.productId).filter((p) => refresh || specials[p] === undefined);
    const spFound = await fetchSpecials([...new Set(spIds)], pricing?.type === 'mayoreo' ? 'mayoreo' : pricing?.type === 'taller' ? 'taller' : 'publico');
    if (get().customerId !== id) return false;
    specials = { ...get().specials, ...spFound };
    let workshopItems = get().workshopItems;
    if (pricing?.type === 'taller') {
      // Solo los artículos de la lista de taller llevan descuento: se consulta en cada nota (refresh) o lo desconocido.
      const ids = get().lines.map((l) => l.productId).filter((p) => refresh || workshopItems[p] === undefined);
      const found = await fetchWorkshopItems([...new Set(ids)]);
      if (get().customerId !== id) return false;
      workshopItems = { ...get().workshopItems, ...found };
    } else workshopItems = {};
    const prices = new Map<string, { unit: number; list?: number }>();
    for (const l of get().lines) {
      const prod = await repos.product.byId(companyId, l.productId);
      if (prod) prices.set(l.productId, linePrice(prod, pricing, specials[l.productId], workshopItems[l.productId], l.cashDiscount));
    }
    let changed = false;
    set({
      pricing, specials, workshopItems,
      lines: get().lines.map((l) => {
        const price = prices.get(l.productId);
        if (!price || (price.unit === l.unitPrice && price.list === l.listPrice)) return l;
        if (price.unit !== l.unitPrice) changed = true;
        const { listPrice: _old, ...rest } = l;
        return { ...rest, unitPrice: price.unit, ...(price.list ? { listPrice: price.list } : {}) };
      })
    });
    return changed;
  },

  async park(companyId, branch) {
    const { lines, customerId } = get();
    if (!lines.length) return null;
    const { id } = await parkPending(companyId, branch, lines, customerId); // un rechazo del servidor se lanza y el ticket se conserva
    get().clear();
    return id;
  },

  async resume(companyId, pendingId) {
    const pending = await repos.pendingSale.byId(companyId, pendingId);
    if (!pending) return;
    await get().load(companyId, pending.customerId, pending.lines);
    await repos.pendingSale.remove(companyId, pendingId);
  },

  async load(companyId, customerId, lines) {
    set({ lines, customerId, companyId, specials: {}, workshopItems: {} });
    await get().syncPricing(companyId, false); // recupera la lista de precio del cliente
  }
}));
