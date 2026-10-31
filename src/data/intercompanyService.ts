import { mapProduct, type IcOp } from '../domain/intercompany';
import { atomic } from './tx';
import { useConnection } from '../stores/connection';
import { db } from './db';
import { enqueue } from './outbox';
import { PRODUCT_MAP } from './productMap';
import { repos } from './repositories';

/** Origen y destino de la mercancía: el almacén principal de cada empresa. */
const WAREHOUSE = 'principal' as const;
const online = () => useConnection.getState().online;

const fakeUuid = () =>
  Array.from({ length: 3 }, () => Math.floor(Math.random() * 0x10000).toString(16).toUpperCase().padStart(4, '0')).join('-');

export interface CreateOpInput {
  sellerId: string;
  buyerId: string;
  lines: Array<{ productId: string; qty: number }>;
  authorizedBy: string;
  payment: string;
}

export type CreateOpResult =
  | { ok: true; op: IcOp }
  | { ok: false; reason: 'empty' | 'same_company' | 'authorization_required' }
  | { ok: false; reason: 'unmapped' | 'not_found'; productId: string };

/** Venta intercompany: la emite la empresa vendedora con su lista de precios; requiere autorización. */
async function createOpTx(input: CreateOpInput): Promise<CreateOpResult> {
  const wanted = input.lines.filter((l) => l.qty > 0);
  if (!wanted.length) return { ok: false, reason: 'empty' };
  if (input.sellerId === input.buyerId) return { ok: false, reason: 'same_company' };
  if (!input.authorizedBy.trim()) return { ok: false, reason: 'authorization_required' };

  const lines: IcOp['lines'] = [];
  for (const l of wanted) {
    const p = await repos.product.byId(input.sellerId, l.productId);
    if (!p) return { ok: false, reason: 'not_found', productId: l.productId };
    if (!mapProduct(PRODUCT_MAP, input.sellerId, l.productId, input.buyerId)) return { ok: false, reason: 'unmapped', productId: l.productId };
    lines.push({ productId: p.id, sku: p.sku, name: p.name, qty: l.qty, unitPrice: p.price, shipped: 0, received: 0 });
  }

  const id = await db.transaction('rw', db.folios, async () => {
    const row = (await db.folios.get('group:ic')) ?? { key: 'group:ic', next: 1 };
    await db.folios.put({ ...row, next: row.next + 1 });
    return `IC-${String(row.next).padStart(4, '0')}`;
  });
  const op: IcOp = {
    id, sellerId: input.sellerId, buyerId: input.buyerId, status: 'autorizada', createdAt: new Date().toISOString(),
    lines, payment: input.payment, authorizedBy: input.authorizedBy
  };
  await repos.intercompany.save(op);
  return { ok: true, op };
}

export type IcResult =
  | { ok: true; op: IcOp }
  | { ok: false; reason: 'offline' | 'not_found' | 'invalid_state' | 'invalid' }
  | { ok: false; reason: 'stock'; productId: string };

/** Timbra el CFDI (con Carta Porte), surte desde el vendedor y deja la mercancía en tránsito. */
async function issueCfdiTx(opId: string): Promise<IcResult> {
  if (!online()) return { ok: false, reason: 'offline' };
  const op = await repos.intercompany.byId(opId);
  if (!op) return { ok: false, reason: 'not_found' };
  if (op.status !== 'autorizada') return { ok: false, reason: 'invalid_state' };
  for (const l of op.lines) {
    const p = await repos.product.byId(op.sellerId, l.productId);
    if (!p || (!p.service && l.qty > p.stock[WAREHOUSE])) return { ok: false, reason: 'stock', productId: l.productId };
  }
  for (const l of op.lines) await repos.product.adjustStock(op.sellerId, WAREHOUSE, l.productId, -l.qty);
  const updated: IcOp = {
    ...op, status: 'en_transito', lines: op.lines.map((l) => ({ ...l, shipped: l.qty })),
    cfdi: { uuid: fakeUuid(), cartaPorte: true, issuedAt: new Date().toISOString() }
  };
  await repos.intercompany.save(updated);
  await enqueue({ type: 'intercompany', companyId: op.sellerId, payload: { intercompany: op.id } });
  return { ok: true, op: updated };
}

/** Recepción (parcial permitida): el inventario del comprador sube con el producto equivalente mapeado. */
async function receiveOpTx(opId: string, received: Record<string, number>, receivedBy: string): Promise<IcResult> {
  if (!online()) return { ok: false, reason: 'offline' };
  const op = await repos.intercompany.byId(opId);
  if (!op) return { ok: false, reason: 'not_found' };
  if (op.status !== 'en_transito') return { ok: false, reason: 'invalid_state' };
  let any = false;
  for (const l of op.lines) {
    const qty = received[l.productId] ?? 0;
    if (qty < 0 || qty > l.shipped - l.received) return { ok: false, reason: 'invalid' };
    if (qty > 0) any = true;
  }
  if (!any) return { ok: false, reason: 'invalid' };

  for (const l of op.lines) {
    const qty = received[l.productId] ?? 0;
    const buyerProduct = mapProduct(PRODUCT_MAP, op.sellerId, l.productId, op.buyerId);
    if (qty > 0 && buyerProduct) await repos.product.adjustStock(op.buyerId, WAREHOUSE, buyerProduct, qty);
  }
  const lines = op.lines.map((l) => ({ ...l, received: l.received + (received[l.productId] ?? 0) }));
  const complete = lines.every((l) => l.received === l.shipped);
  const updated: IcOp = { ...op, lines, status: complete ? 'recibida' : 'en_transito' };
  await repos.intercompany.save(updated);
  await enqueue({ type: 'intercompany', companyId: op.buyerId, payload: { intercompany: op.id, receivedBy } });
  return { ok: true, op: updated };
}

export const createOp = (...a: Parameters<typeof createOpTx>) => atomic(() => createOpTx(...a));
export const issueCfdi = (...a: Parameters<typeof issueCfdiTx>) => atomic(() => issueCfdiTx(...a));
export const receiveOp = (...a: Parameters<typeof receiveOpTx>) => atomic(() => receiveOpTx(...a));
