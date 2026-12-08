import { folio10, pendienteBody, type PendienteInput } from '../api/pendientes';
import { ApiError } from '../api/errors';
import { cartCount, cartTotal } from '../domain/cart';
import { customerDays } from '../domain/creditTerms';
import type { CartLine } from '../domain/types';
import { useConnection } from '../stores/connection';
import { useSession } from '../stores/session';
import { useShift } from '../stores/shift';
import { turnoOf } from './outbox';
import { repos } from './repositories';
import type { BranchKey } from './types';

/**
 * Ventas pendientes. Con el backend real (`VITE_API_MODE=api`) viven en la base de datos: se listan con `/ventas-pendientes/:sucursal`,
 * se recuperan con `/detalle-kasiedo/:idmaeedo` y se guardan en `POST /kassido/`. Si guardar no se puede (sin red, endpoint caído),
 * la venta queda en Dexie como «local, sin enviar» y se reintenta al abrir el listado. En modo mock todo es local (como antes).
 */

export interface PendingItem {
  /** Clave única en la lista (folio local o `IDMAEEDO` del servidor). */
  key: string; folio: string; source: 'server' | 'local'; idmaeedo?: number | string;
  customerId: string; customerName: string; createdAt: string; total: number; itemCount: number; cashier?: string;
}
export interface PendingList { items: PendingItem[]; /** true si no se pudo consultar el servidor (se muestran solo las locales). */ offline: boolean }
export interface Recovered { customerId: string; lines: CartLine[]; /** Artículos que no están en el catálogo local y se omitieron. */ missing: number; customerMissing: boolean }

const isApi = async () => (await import('../api')).API_MODE === 'api';
const online = () => useConnection.getState().online && (typeof navigator === 'undefined' || navigator.onLine);
const PUBLIC_NAME = 'Público en general';
/** Código interno del servidor para público en general (`C` + sucursal + `0000`). */
const isPublicCode = (code: string, kosu: string) => !code || code === `C${kosu}0000` || /^C\d+0000$/.test(code);

async function apiParts() {
  const { posnbr, catalogSource } = await import('../api');
  const m = useSession.getState().user?.modality;
  const { kosu, kobo } = catalogSource();
  return { posnbr, kosu, kobo, caja: m?.register ?? '', modalidad: m?.code ?? '', cajero: useSession.getState().user?.name ?? '', kofu: useSession.getState().user?.username ?? '', turno: turnoOf({ turno: useSession.getState().user?.turno?.id }) };
}

/** Datos completos (nombres, unidades, cliente) de una venta pendiente local para armar el cuerpo del servidor. */
async function inputFor(companyId: string, branch: BranchKey, folio: string, createdAt: string, customerId: string, lines: CartLine[]): Promise<PendienteInput> {
  const customer = customerId === 'public' ? undefined : await repos.customer.byId(companyId, customerId);
  const full = await Promise.all(lines.map(async (l) => {
    const p = await repos.product.byId(companyId, l.productId);
    return { productId: l.productId, name: p?.name ?? l.productId, sku: p?.sku ?? l.productId, qty: l.qty, unitPrice: l.unitPrice, listPrice: l.listPrice, unit1: p?.unit1, unit2: p?.unit2, rludpr: p?.rludpr, tipr: p?.tipr };
  }));
  return { folio, companyId, branch, createdAt, shiftNumber: useShift.getState().shift?.number ?? 0, customerId, customerName: customer?.name ?? PUBLIC_NAME, rfc: customer?.rfc ?? '', creditDays: customerDays(customer?.terms), priceList: customer?.priceList, lines: full };
}

const keyOf = (companyId: string, folio: string) => `pending:${companyId}:${folio}`;

/** Se puede guardar en local y reintentar: sin red, error del servidor o ruta aún inexistente. */
const retryable = (e: unknown) => !(e instanceof ApiError) || e.kind === 'network' || e.kind === 'server' || e.status === 404 || e.status === 405;

async function send(companyId: string, branch: BranchKey, folio: string, createdAt: string, customerId: string, lines: CartLine[]): Promise<string | undefined> {
  const a = await apiParts();
  const body = pendienteBody(await inputFor(companyId, branch, folio, createdAt, customerId, lines), a);
  const r = await a.posnbr.guardarPendiente(body, keyOf(companyId, folio));
  return r.serverFolio;
}

/** Reintenta enviar las pendientes que quedaron locales; las aceptadas (o duplicadas) se quitan de Dexie. */
async function flushLocal(companyId: string, branch: BranchKey): Promise<void> {
  for (const p of await repos.pendingSale.listByBranch(companyId, branch)) {
    try {
      await send(companyId, branch, p.id, p.createdAt, p.customerId, p.lines);
      await repos.pendingSale.remove(companyId, p.id);
    } catch { /* sigue local; se reintenta la próxima vez */ }
  }
}

/** Ventas pendientes de la sucursal: servidor (api, con conexión) + las que quedaron locales sin enviar. En mock, solo locales. */
export async function listPending(companyId: string, branch: BranchKey): Promise<PendingList> {
  const customers = await repos.customer.list(companyId);
  const names = new Map(customers.map((c) => [c.id, c.name]));
  const local = async (): Promise<PendingItem[]> => (await repos.pendingSale.listByBranch(companyId, branch)).map((p) => ({
    key: `local:${p.id}`, folio: p.id, source: 'local', customerId: p.customerId, customerName: names.get(p.customerId) ?? PUBLIC_NAME,
    createdAt: p.createdAt, total: cartTotal(p.lines), itemCount: cartCount(p.lines)
  }));
  if (!(await isApi())) return { items: await local(), offline: false };
  if (!online()) return { items: await local(), offline: true };
  try {
    await flushLocal(companyId, branch);
    const a = await apiParts();
    const server = (await a.posnbr.ventasPendientes(a.kosu)).map((s): PendingItem => ({
      key: `server:${s.idmaeedo}`, folio: s.folio, source: 'server', idmaeedo: s.idmaeedo,
      customerId: isPublicCode(s.customerId, a.kosu) ? 'public' : s.customerId,
      customerName: s.customerName || (isPublicCode(s.customerId, a.kosu) ? PUBLIC_NAME : names.get(s.customerId) ?? s.customerId), createdAt: s.createdAt, total: s.total, itemCount: s.itemCount, cashier: s.cashier
    }));
    return { items: [...(await local()), ...server], offline: false };
  } catch {
    return { items: await local(), offline: true };
  }
}

export async function countPending(companyId: string, branch: BranchKey): Promise<number> {
  return (await listPending(companyId, branch)).items.length;
}

/** Guarda el ticket en curso como pendiente. Devuelve el folio y si quedó en el servidor; un rechazo del servidor se lanza (no se pierde en silencio). */
export async function parkPending(companyId: string, branch: BranchKey, lines: CartLine[], customerId: string): Promise<{ id: string; remote: boolean }> {
  const createdAt = new Date().toISOString();
  const api = await isApi();
  if (!api) { // modo mock: todo local con el consecutivo PV-0000 de siempre
    const existing = await repos.pendingSale.list(companyId);
    const next = existing.reduce((m, p) => Math.max(m, Number(p.id.replace(/\D/g, '')) || 0), 0) + 1;
    const id = `PV-${String(next).padStart(4, '0')}`;
    await repos.pendingSale.save({ id, companyId, branch, createdAt, customerId, lines });
    return { id, remote: false };
  }
  // Folio de 10 dígitos que genera el POS: va en el cuerpo (`folio`), en la Idempotency-Key y en Dexie si queda local.
  const folio = await repos.folio.next(companyId, branch, 'pending');
  if (online()) {
    try {
      const serverFolio = folio10(await send(companyId, branch, folio, createdAt, customerId, lines) ?? '');
      return { id: /^\d{10}$/.test(serverFolio) ? serverFolio : folio, remote: true };
    } catch (e) {
      if (!retryable(e)) throw e;
    }
  }
  const id = folio;
  await repos.pendingSale.save({ id, companyId, branch, createdAt, customerId, lines });
  return { id, remote: false };
}

/** Partidas y cliente de una pendiente. Las del servidor se piden por `IDMAEEDO` y se reconstruyen con el catálogo local (el precio lo fija la lista vigente del cliente). */
export async function recoverPending(companyId: string, item: PendingItem): Promise<Recovered> {
  if (item.source === 'local') {
    const p = await repos.pendingSale.byId(companyId, item.folio);
    return { customerId: p?.customerId ?? 'public', lines: p?.lines ?? [], missing: 0, customerMissing: false };
  }
  const { posnbr } = await apiParts();
  const detail = await posnbr.detallePendiente(item.idmaeedo as number | string);
  const lines: CartLine[] = [];
  let missing = 0;
  for (const d of detail) {
    const product = await repos.product.byId(companyId, d.code);
    if (!product) { missing++; continue; }
    const found = lines.find((l) => l.productId === product.id);
    if (found) found.qty += d.qty;
    else lines.push({ productId: product.id, qty: d.qty, unitPrice: product.price });
  }
  const customerMissing = item.customerId !== 'public' && !(await repos.customer.byId(companyId, item.customerId));
  return { customerId: customerMissing ? 'public' : item.customerId, lines, missing, customerMissing };
}

export async function removeLocalPending(companyId: string, folio: string): Promise<void> {
  await repos.pendingSale.remove(companyId, folio);
}
