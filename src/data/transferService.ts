import { ulid } from 'ulid';
import { atomic } from './tx';
import { enqueue } from './outbox';
import { transferReceivedFor, type ReceptionGuide } from '../domain/transfers';
import { db } from './db';
import { repos } from './repositories';
import type { BranchKey, TransferDoc, Warehouse } from './types';

const num = (id: string) => id.replace(/\D/g, '');

export interface RequestTransferInput {
  companyId: string;
  requester: BranchKey;
  /** Almacén local (`BranchKey`, demostración) o código «KOSU/KOBO» de una bodega del backend. */
  supplier: string;
  /** Nombre de la bodega surtidora (backend) para mostrarlo aunque no haya conexión. */
  supplierName?: string;
  lines: Array<{ productId: string; requested: number }>;
  note: string;
  requestedBy: string;
  /** KOFU del solicitante. */
  requesterCode?: string;
  /** Valida contra el stock de la surtidora (default sí). Desactivar cuando el catálogo no trae existencias de otras bodegas. */
  checkStock?: boolean;
}

export type RequestTransferResult =
  | { ok: true; transfer: TransferDoc }
  | { ok: false; reason: 'empty' | 'same_warehouse' }
  | { ok: false; reason: 'stock'; productId: string; available: number };

/** Rastro de auditoría de los movimientos de traslado (AGENTS.md §6.5, §9.2). */
const audit = (companyId: string, user: string, action: string, entity: string, before: unknown, after: unknown, reason = '') =>
  db.audit.add({ id: ulid(), companyId, at: new Date().toISOString(), user, action, entity, before, after, reason, authorizedBy: '' });

/** Pedido de mercancía entre almacenes de la misma empresa (solicitud → surtido → tránsito → recepción). */
async function requestTransferTx(input: RequestTransferInput): Promise<RequestTransferResult> {
  const lines = input.lines.filter((l) => l.requested > 0);
  if (!lines.length) return { ok: false, reason: 'empty' };
  if (input.requester === input.supplier) return { ok: false, reason: 'same_warehouse' };
  if (input.checkStock !== false) {
    const wanted = new Map<string, number>();
    for (const l of lines) wanted.set(l.productId, (wanted.get(l.productId) ?? 0) + l.requested);
    for (const [productId, qty] of wanted) {
      const p = await repos.product.byId(input.companyId, productId);
      const have = p?.stock[input.supplier as BranchKey] ?? 0;
      if (p && !p.service && qty > have) return { ok: false, reason: 'stock', productId, available: have };
    }
  }
  const transfer: TransferDoc = {
    id: await repos.folio.next(input.companyId, input.requester, 'transfer'), companyId: input.companyId,
    requester: input.requester, supplier: input.supplier, supplierName: input.supplierName, createdAt: new Date().toISOString(),
    requestedBy: input.requestedBy, requestedByCode: input.requesterCode, note: input.note,
    folio: await repos.folio.next(input.companyId, input.requester, 'order'),
    lines: lines.map((l) => ({ productId: l.productId, requested: l.requested, shipped: 0 })),
    transferGuide: null, receptionGuides: []
  };
  await repos.transfer.save(transfer);
  await audit(input.companyId, input.requestedBy, 'transfer_request', transfer.id, null, { requester: input.requester, supplier: input.supplier, lines: transfer.lines.length }, input.note);
  return { ok: true, transfer };
}

export interface FulfillInput {
  companyId: string;
  id: string;
  shipped: Record<string, number>;
  shippedBy: string;
  note: string;
}

export type FulfillResult =
  | { ok: true; transfer: TransferDoc }
  | { ok: false; reason: 'not_found' | 'already_shipped' | 'invalid' }
  | { ok: false; reason: 'stock'; productId: string };

/** Surte el pedido: genera la guía de traslado, descuenta la surtidora y deja la mercancía en tránsito. */
async function fulfillTransferTx(input: FulfillInput): Promise<FulfillResult> {
  const t = await repos.transfer.byId(input.companyId, input.id);
  if (!t) return { ok: false, reason: 'not_found' };
  if (t.transferGuide) return { ok: false, reason: 'already_shipped' };
  const supplier = t.supplier as BranchKey;
  let total = 0;
  for (const line of t.lines) {
    const qty = input.shipped[line.productId] ?? 0;
    if (qty < 0 || qty > line.requested) return { ok: false, reason: 'invalid' };
    if (qty > 0) {
      const p = await repos.product.byId(input.companyId, line.productId);
      if (p && !p.service && qty > p.stock[supplier]) return { ok: false, reason: 'stock', productId: line.productId };
    }
    total += qty;
  }
  if (total === 0) return { ok: false, reason: 'invalid' };

  for (const line of t.lines) {
    const qty = input.shipped[line.productId] ?? 0;
    if (qty > 0) {
      await repos.product.adjustStock(input.companyId, supplier, line.productId, -qty);
      await repos.product.adjustStock(input.companyId, 'transit', line.productId, qty);
    }
  }
  const updated: TransferDoc = {
    ...t,
    lines: t.lines.map((l) => ({ ...l, shipped: input.shipped[l.productId] ?? 0 })),
    transferGuide: { id: `GT-${num(t.id)}`, createdAt: new Date().toISOString(), shippedBy: input.shippedBy, note: input.note }
  };
  await repos.transfer.save(updated);
  await audit(input.companyId, input.shippedBy, 'transfer_fulfill', t.id, 'solicitud', 'en_transito', input.note);
  return { ok: true, transfer: updated };
}

export interface ReceiveInput {
  companyId: string;
  id: string;
  received: Record<string, number>;
  receivedBy: string;
  note: string;
}

export type ReceiveResult =
  | { ok: true; transfer: TransferDoc; guide: ReceptionGuide }
  | { ok: false; reason: 'not_found' | 'not_shipped' | 'invalid' };

/** Registra una guía de recepción (puede ser parcial); lo no recibido queda pendiente en la misma guía de traslado. */
async function receiveTransferTx(input: ReceiveInput): Promise<ReceiveResult> {
  const t = await repos.transfer.byId(input.companyId, input.id);
  if (!t) return { ok: false, reason: 'not_found' };
  if (!t.transferGuide) return { ok: false, reason: 'not_shipped' };
  const requester = t.requester as BranchKey;
  const guideLines: Array<{ productId: string; qty: number }> = [];
  for (const line of t.lines) {
    const qty = input.received[line.productId] ?? 0;
    if (qty < 0 || qty > line.shipped - transferReceivedFor(line.productId, t)) return { ok: false, reason: 'invalid' };
    if (qty > 0) guideLines.push({ productId: line.productId, qty });
  }
  if (!guideLines.length) return { ok: false, reason: 'invalid' };

  for (const l of guideLines) {
    await repos.product.adjustStock(input.companyId, 'transit', l.productId, -l.qty);
    await repos.product.adjustStock(input.companyId, requester, l.productId, l.qty);
  }
  const guide: ReceptionGuide = {
    id: `GR-${num(t.id)}-${String(t.receptionGuides.length + 1).padStart(2, '0')}`, createdAt: new Date().toISOString(),
    receivedBy: input.receivedBy, note: input.note, lines: guideLines
  };
  const updated = { ...t, receptionGuides: [...t.receptionGuides, guide] };
  await repos.transfer.save(updated);
  await audit(input.companyId, input.receivedBy, 'transfer_receive', t.id, guide.id, { pieces: guideLines.reduce((s, l) => s + l.qty, 0) }, input.note);
  return { ok: true, transfer: updated, guide };
}

export interface AdjustInput {
  companyId: string;
  warehouse: Warehouse;
  productId: string;
  delta: number;
  reason: string;
  authorizedBy: string;
  user: string;
}

export type AdjustResult = { ok: true } | { ok: false; reason: 'reason_required' | 'authorization_required' | 'not_found' | 'negative' | 'invalid' };

/** Ajuste de inventario con motivo y autorización; el stock negativo se bloquea y todo ajuste queda auditado. */
async function adjustInventoryTx(input: AdjustInput): Promise<AdjustResult> {
  if (!input.reason.trim()) return { ok: false, reason: 'reason_required' };
  if (!input.authorizedBy.trim()) return { ok: false, reason: 'authorization_required' };
  if (!input.delta) return { ok: false, reason: 'invalid' };
  const p = await repos.product.byId(input.companyId, input.productId);
  if (!p) return { ok: false, reason: 'not_found' };
  const before = p.stock[input.warehouse];
  if (before + input.delta < 0) return { ok: false, reason: 'negative' };
  await repos.product.adjustStock(input.companyId, input.warehouse, input.productId, input.delta);
  await db.audit.add({
    id: ulid(), companyId: input.companyId, at: new Date().toISOString(), user: input.user, action: 'inventory_adjust',
    entity: input.productId, before, after: before + input.delta, reason: input.reason, authorizedBy: input.authorizedBy
  });
  return { ok: true };
}

export const requestTransfer = (...a: Parameters<typeof requestTransferTx>) => atomic(async () => {
  const r = await requestTransferTx(...a);
  if (r.ok) await enqueue({ type: 'transfer', companyId: a[0].companyId, idempotencyKey: `order:${a[0].companyId}:${r.transfer.folio}`, payload: { action: 'request', id: r.transfer.id } });
  return r;
});
export const fulfillTransfer = (...a: Parameters<typeof fulfillTransferTx>) => atomic(async () => {
  const r = await fulfillTransferTx(...a);
  if (r.ok) await enqueue({ type: 'transfer', companyId: a[0].companyId, payload: { action: 'fulfill', id: r.transfer.id } });
  return r;
});
export const receiveTransfer = (...a: Parameters<typeof receiveTransferTx>) => atomic(async () => {
  const r = await receiveTransferTx(...a);
  if (r.ok) await enqueue({ type: 'transfer', companyId: a[0].companyId, payload: { action: 'receive', id: r.transfer.id, guide: r.guide.id } });
  return r;
});
export const adjustInventory = (...a: Parameters<typeof adjustInventoryTx>) => atomic(async () => {
  const r = await adjustInventoryTx(...a);
  if (r.ok) await enqueue({ type: 'inventory', companyId: a[0].companyId, payload: { productId: a[0].productId, delta: a[0].delta, reason: a[0].reason } });
  return r;
});
