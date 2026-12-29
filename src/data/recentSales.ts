import type { RecienteVenta } from '../api/recientes';
import { useConnection } from '../stores/connection';
import { repos } from './repositories';
import type { BranchKey, Sale } from './types';

/**
 * Ventas recientes para Devoluciones. Con el backend real (`VITE_API_MODE=api`) y conexión, la lista sale de `GET /recientes/:sucursal`
 * (todas las cajas de la sucursal, sin precios ni totales). Sin conexión, si el servidor falla o en modo mock, se usan las ventas de este equipo.
 */
export interface RecentSale {
  key: string;
  folio: string;
  createdAt: string;
  customerName: string;
  seller?: string;
  pieces: number;
  /** Solo en ventas de este equipo: la lista del servidor no trae importes. */
  total?: number;
  invoiced: boolean;
  /** Venta grabada en este equipo (precios reales). */
  local?: Sale;
  /** Documento de `/recientes/` (sin precios). */
  server?: RecienteVenta;
}
export interface RecentList { items: RecentSale[]; /** true si no se pudo consultar el servidor y se muestran solo las de este equipo. */ offline: boolean }

const PUBLIC_NAME = 'Público en general';
/** Código interno del servidor para público en general (`C` + sucursal + `0000`). */
const isPublicCode = (code: string) => !code || /^C\d+0000$/.test(code);
const online = () => useConnection.getState().online && (typeof navigator === 'undefined' || navigator.onLine);

const fromLocal = (s: Sale): RecentSale => ({
  key: `local:${s.id}`, folio: s.nudo ?? s.id, createdAt: s.createdAt, customerName: s.customerName,
  pieces: s.lines.reduce((t, l) => t + l.qty, 0), total: s.total, invoiced: s.status === 'Facturado', local: s
});

export async function listRecentSales(companyId: string, branch: BranchKey): Promise<RecentList> {
  const localSales = (await repos.sale.listByBranch(companyId, branch)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const localOnly = (offline: boolean): RecentList => ({ items: localSales.map(fromLocal), offline });
  const { API_MODE, posnbr, catalogSource } = await import('../api');
  if (API_MODE !== 'api') return localOnly(false);
  if (!online()) return localOnly(true);
  let server: RecienteVenta[];
  try {
    server = await posnbr.recientes(catalogSource().kosu);
  } catch {
    return localOnly(true);
  }
  const customers = new Map((await repos.customer.list(companyId)).map((c) => [c.id, c.name]));
  return {
    offline: false,
    items: server.map((r) => {
      // Si la venta se grabó en este equipo se usa la local (con precios reales); el folio impreso es el `nudo` del servidor.
      const local = localSales.find((s) => s.nudo === r.folio || s.id === r.folio || (s.idmaeedo != null && String(s.idmaeedo) === r.idmaeedo));
      return {
        key: `server:${r.idmaeedo}`, folio: r.folio, createdAt: r.createdAt || local?.createdAt || '',
        customerName: local?.customerName ?? (isPublicCode(r.customerCode) ? PUBLIC_NAME : customers.get(r.customerCode) ?? r.customerCode),
        seller: r.seller || undefined, pieces: r.pieces, invoiced: local?.status === 'Facturado', server: r, ...(local ? { local } : {})
      };
    })
  };
}

/** Busca por folio entre la lista y las ventas de este equipo (folio local o `nudo` del servidor). */
export async function findRecentSale(companyId: string, items: RecentSale[], folio: string): Promise<RecentSale | null> {
  const q = folio.trim().toUpperCase();
  if (!q) return null;
  const hit = items.find((i) => i.folio.toUpperCase() === q || i.local?.id.toUpperCase() === q);
  if (hit) return hit;
  const local = (await repos.sale.list(companyId)).find((s) => s.id.toUpperCase() === q || s.nudo?.toUpperCase() === q);
  return local ? fromLocal(local) : null;
}

/**
 * Venta para devolver. La de este equipo se usa tal cual. La del servidor se arma con sus artículos y cantidades; como `/recientes/` no trae
 * precios, cada pieza toma el precio público del catálogo local (`catalogPrice`). Los artículos que no están en el catálogo se omiten (`missing`).
 */
export async function saleForReturn(companyId: string, branch: BranchKey, item: RecentSale): Promise<{ sale: Sale; catalogPrice: boolean; missing: number }> {
  if (item.local) return { sale: item.local, catalogPrice: false, missing: 0 };
  const r = item.server!;
  const lines: Sale['lines'] = [];
  let missing = 0;
  for (const l of r.lines) {
    const p = await repos.product.byId(companyId, l.code);
    if (!p) { missing++; continue; }
    lines.push({ productId: p.id, name: l.name || p.name, sku: p.sku, qty: l.qty, price: p.price, returned: 0, unit1: p.unit1, unit2: p.unit2, rludpr: p.rludpr, tipr: p.tipr });
  }
  const customerId = isPublicCode(r.customerCode) ? 'public' : r.customerCode;
  const customer = customerId === 'public' ? undefined : await repos.customer.byId(companyId, customerId);
  return {
    catalogPrice: true, missing,
    sale: {
      id: r.folio, companyId, branch, createdAt: r.createdAt, customerId: customer ? customerId : 'public',
      customerName: item.customerName, rfc: customer?.rfc ?? '', total: lines.reduce((t, l) => t + l.price * l.qty, 0),
      method: 'cash', methodLabel: 'Venta del servidor', status: 'Pendiente', shiftNumber: 0, lines,
      idmaeedo: r.idmaeedo, nudo: r.folio, priceList: customer?.priceList
    }
  };
}
