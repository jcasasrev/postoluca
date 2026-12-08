import { monotonicFactory } from 'ulid';
import { db, type OutboxRow } from './db';
import { PAYMENT_REJECTIONS, REJECTIONS, legacyValidate, type LegacyRejection } from './legacySim';
import { useConnection } from '../stores/connection';

export type { LegacyRejection } from './legacySim';

// Ids crecientes aun dentro del mismo milisegundo: la venta de un apartado siempre sale antes que su anticipo.
const ulid = monotonicFactory();

export interface EnqueueInput {
  type: OutboxRow['type'];
  companyId: string;
  payload: unknown;
  /** Para forzar el orden de envío entre dos filas encoladas en el mismo instante (p. ej. devolución antes de la venta del cambio). */
  createdAt?: string;
  idempotencyKey?: string;
}

export interface DrainResult {
  ok: OutboxRow[];
  rejected: Array<{ item: OutboxRow; rejection: LegacyRejection }>;
  /** Hay filas que siguen pendientes por un fallo transitorio (red, servidor caído) o por sesión vencida. */
  stalled?: 'network' | 'server' | 'unauthorized';
}

/** Resultado de enviar una venta al servidor. */
export type SendResult =
  | { kind: 'ok'; serverRef?: string }
  | { kind: 'rejected'; rejection: LegacyRejection }
  | { kind: 'retry'; error: string; server?: boolean }
  | { kind: 'unauthorized' };

/** Envía una fila (venta o pago) al servidor real. Sin enviador configurado (mock/pruebas) la cola usa el simulador local. */
export type SaleSender = (row: OutboxRow) => Promise<SendResult>;
export type RowSender = SaleSender;

/** Tras este número de respuestas 5xx seguidas la venta pasa a «rechazada» (visible para el cajero); nunca se descarta. */
export const MAX_SERVER_ATTEMPTS = 5;
const backoffMs = (attempts: number) => Math.min(5 * 60_000, 5_000 * 2 ** Math.max(0, attempts - 1));

let sender: RowSender | null = null;
let paymentSender: RowSender | null = null;
let returnSender: RowSender | null = null;
let pedidoSender: RowSender | null = null;
let recepcionSender: RowSender | null = null;
let corteSender: RowSender | null = null;
export const setCorteSender = (s: RowSender | null) => { corteSender = s; };
export const setSaleSender = (s: RowSender | null) => { sender = s; };
export const setPaymentSender = (s: RowSender | null) => { paymentSender = s; };
export const setReturnSender = (s: RowSender | null) => { returnSender = s; };
export const setPedidoSender = (s: RowSender | null) => { pedidoSender = s; };
export const setRecepcionSender = (s: RowSender | null) => { recepcionSender = s; };

/** Enviador real que corresponde a la fila, si hay uno configurado (ventas y pagos se graban en el servidor). */
const senderFor = (row: OutboxRow): RowSender | null => (isSalePost(row) ? sender : isPaymentPost(row) ? paymentSender : isReturnPost(row) ? returnSender : isPedidoPost(row) ? pedidoSender : isRecepcionPost(row) ? recepcionSender : isCortePost(row) ? corteSender : null);

/** ¿La fila es una venta que se graba en el servidor? (las filas `sale` de facturación llevan `invoiceId`). */
export function isSalePost(row: OutboxRow): boolean {
  const p = (row.payload ?? {}) as { saleId?: unknown; invoiceId?: unknown };
  return row.type === 'sale' && typeof p.saleId === 'string' && p.invoiceId === undefined;
}

/** ¿La fila es una cobranza (abonos a uno o varios documentos) que se graba en el servidor? `payload.paymentIds` (o `paymentId` en filas anteriores). */
export function isPaymentPost(row: OutboxRow): boolean {
  if (row.type !== 'payment') return false;
  const p = (row.payload ?? {}) as { paymentId?: unknown; paymentIds?: unknown };
  return typeof p.paymentId === 'string' || (Array.isArray(p.paymentIds) && p.paymentIds.length > 0);
}

/** ¿La fila es una devolución que se graba en el servidor? (`payload.returnId`). */
export function isReturnPost(row: OutboxRow): boolean {
  return row.type === 'return' && typeof (row.payload as { returnId?: unknown } | null)?.returnId === 'string';
}

/** ¿La fila es un pedido a otra bodega que se graba en el servidor? (solo la solicitud; surtir y recibir siguen locales). `payload.action === 'request'`. */
export function isPedidoPost(row: OutboxRow): boolean {
  const p = (row.payload ?? {}) as { action?: unknown; id?: unknown };
  return row.type === 'transfer' && p.action === 'request' && typeof p.id === 'string';
}

/** ¿La fila es la recepción de una guía de traslado que se graba en el servidor? (`payload.idmaeedo`). */
export function isRecepcionPost(row: OutboxRow): boolean {
  return row.type === 'reception' && typeof (row.payload as { idmaeedo?: unknown } | null)?.idmaeedo === 'number';
}

/** ¿La fila es un corte Z que se graba en el servidor? (lleva `payload.snapshot`; las filas anteriores sin foto siguen con el simulador). */
export function isCortePost(row: OutboxRow): boolean {
  const p = (row.payload ?? {}) as { action?: unknown; snapshot?: unknown };
  return row.type === 'shift' && p.action === 'cutZ' && typeof p.snapshot === 'object' && p.snapshot !== null;
}

let turnoProvider: (() => string | undefined) | null = null;
/** Turno de la sesión (elegido al iniciar sesión): se graba en cada operación al encolarla, así la cola offline manda el turno con que se hizo. */
export const setTurnoProvider = (fn: (() => string | undefined) | null) => { turnoProvider = fn; };

/** `payload.turno` (id del backend) → número para el campo `turno` de los cuerpos; undefined si falta o no es numérico (se usa el contador local). */
export function turnoOf(payload: unknown): number | undefined {
  const t = (payload as { turno?: unknown } | null)?.turno;
  const n = typeof t === 'number' ? t : typeof t === 'string' && /^\d+$/.test(t.trim()) ? Number(t.trim()) : NaN;
  return Number.isFinite(n) ? n : undefined;
}

function withTurno(payload: unknown): unknown {
  const turno = turnoProvider?.();
  if (!turno || !payload || typeof payload !== 'object' || Array.isArray(payload) || 'turno' in payload) return payload;
  return { ...(payload as Record<string, unknown>), turno };
}

export async function enqueue(input: EnqueueInput): Promise<OutboxRow> {
  const idempotencyKey = input.idempotencyKey ?? ulid();
  const existing = await db.outbox.where('idempotencyKey').equals(idempotencyKey).first();
  if (existing) return existing;
  const row: OutboxRow = {
    id: ulid(), idempotencyKey, type: input.type, companyId: input.companyId, payload: withTurno(input.payload),
    status: 'pending', createdAt: input.createdAt ?? new Date().toISOString()
  };
  await db.outbox.add(row);
  await useConnection.getState().refreshPending();
  if (isSalePost(row) || isPaymentPost(row) || isReturnPost(row) || isPedidoPost(row) || isRecepcionPost(row) || isCortePost(row)) requestDrain();
  return row;
}

let timer: ReturnType<typeof setTimeout> | undefined;
let listener: ((r: DrainResult) => void) | null = null;
/** Avisa del resultado de los envíos automáticos (rechazos, sesión vencida) para mostrarlos al cajero. */
export const setDrainListener = (fn: ((r: DrainResult) => void) | null) => { listener = fn; };

/** Programa un envío en segundo plano (tras la transacción de la venta); sin enviador real no hace nada. */
export function requestDrain(delayMs = 60): void {
  if (!sender && !paymentSender && !returnSender && !pedidoSender && !recepcionSender && !corteSender) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    void drain()
      .then((r) => { if (r.rejected.length || r.stalled === 'unauthorized') listener?.(r); })
      .catch(() => { /* la fila sigue pendiente; el próximo disparo reintenta */ });
  }, delayMs);
}

let running: Promise<DrainResult> | null = null;

/**
 * Drena la cola. Con enviador real las ventas se graban en el servidor en orden; con el simulador local se validan como antes.
 * Un fallo de red o 5xx deja la fila `pending` y corta la corrida (se conserva el orden); un rechazo la deja `rejected`; nada se descarta.
 * `force` ignora la espera entre reintentos (sincronización manual).
 */
export function drain(opts: { force?: boolean } = {}): Promise<DrainResult> {
  if (running) return running; // una sola corrida a la vez: evita enviar la misma venta dos veces
  running = run(opts).finally(() => { running = null; });
  return running;
}

async function run(opts: { force?: boolean }): Promise<DrainResult> {
  const result: DrainResult = { ok: [], rejected: [] };
  if (!useConnection.getState().online) return result;
  const rows = (await db.outbox.where('status').equals('pending').sortBy('createdAt')).sort((a, b) => (a.createdAt === b.createdAt ? (a.id < b.id ? -1 : 1) : 0));
  for (const row of rows) {
    const send = senderFor(row);
    if (send) {
      if (!opts.force && row.nextAttemptAt && row.nextAttemptAt > new Date().toISOString()) { result.stalled ??= 'server'; break; }
      const attempt = (row.attempts ?? 0) + 1;
      const base: OutboxRow = { ...row, attempts: attempt, lastAttemptAt: new Date().toISOString() };
      let r: SendResult;
      try { r = await send(row); } catch (e) { r = { kind: 'retry', error: e instanceof Error ? e.message : 'Error desconocido' }; }
      if (r.kind === 'ok') {
        const done: OutboxRow = { ...base, status: 'done', rejection: undefined, lastError: undefined, nextAttemptAt: undefined, serverRef: r.serverRef };
        await db.outbox.put(done);
        result.ok.push(done);
      } else if (r.kind === 'rejected') {
        const rejectedRow: OutboxRow = { ...base, status: 'rejected', rejection: r.rejection, nextAttemptAt: undefined };
        await db.outbox.put(rejectedRow);
        result.rejected.push({ item: rejectedRow, rejection: r.rejection });
      } else if (r.kind === 'unauthorized') {
        await db.outbox.put({ ...base, attempts: row.attempts, lastError: 'Sesión vencida: vuelve a iniciar sesión.' });
        result.stalled = 'unauthorized';
        break;
      } else if (r.server && attempt >= MAX_SERVER_ATTEMPTS) {
        const rejection = row.type === 'payment' ? PAYMENT_REJECTIONS.SERVER : REJECTIONS.SERVER;
        const rejectedRow: OutboxRow = { ...base, status: 'rejected', rejection, lastError: r.error, nextAttemptAt: undefined };
        await db.outbox.put(rejectedRow);
        result.rejected.push({ item: rejectedRow, rejection });
      } else {
        await db.outbox.put({ ...base, lastError: r.error, nextAttemptAt: new Date(Date.now() + backoffMs(attempt)).toISOString() });
        result.stalled = r.server ? 'server' : 'network';
        break; // conserva el orden: no se envían ventas posteriores antes que esta
      }
      continue;
    }
    const rejection = legacyValidate(row);
    if (rejection) {
      const rejectedRow: OutboxRow = { ...row, status: 'rejected', rejection };
      await db.outbox.put(rejectedRow);
      result.rejected.push({ item: rejectedRow, rejection });
    } else {
      const done: OutboxRow = { ...row, status: 'done', rejection: undefined };
      await db.outbox.put(done);
      result.ok.push(done);
    }
  }
  await useConnection.getState().refreshPending();
  return result;
}

export async function retry(id: string): Promise<void> {
  const row = await db.outbox.get(id);
  if (!row) return;
  await db.outbox.put({ ...row, status: 'pending', rejection: undefined, attempts: 0, nextAttemptAt: undefined });
  await useConnection.getState().refreshPending();
  if (isSalePost(row) || isPaymentPost(row) || isReturnPost(row) || isPedidoPost(row) || isRecepcionPost(row) || isCortePost(row)) requestDrain();
}

/** ¿Rechazada porque su documento ya no está en este equipo? Incluye filas de versiones anteriores («No se encontró el pago/la venta …»). */
export function isMissingRejection(row: OutboxRow): boolean {
  if (row.status !== 'rejected' || !row.rejection) return false;
  return row.rejection.code === 'MISSING' || (row.rejection.code === 'INVALID' && /^No se encontró (el pago|la venta) /.test(row.rejection.message));
}

export type DiscardResult = { ok: true } | { ok: false; reason: 'authorization_required' | 'not_found' | 'invalid_state' };

/**
 * Resuelve una fila rechazada porque su documento ya no está en este equipo (`MISSING`): no hay nada que reenviar ni reintentar.
 * Requiere autorización; la fila no se borra: pasa a `cancelled` y queda en auditoría (AGENTS.md §14.3: nunca se descarta en silencio).
 */
export async function discardRejected(id: string, authorizedBy: string, user = authorizedBy): Promise<DiscardResult> {
  if (!authorizedBy.trim()) return { ok: false, reason: 'authorization_required' };
  const row = await db.outbox.get(id);
  if (!row) return { ok: false, reason: 'not_found' };
  if (!isMissingRejection(row)) return { ok: false, reason: 'invalid_state' };
  const at = new Date().toISOString();
  const after: OutboxRow = { ...row, status: 'cancelled', serverRef: 'descartado' };
  await db.transaction('rw', db.outbox, db.audit, async () => {
    await db.outbox.put(after);
    await db.audit.add({
      id: ulid(), companyId: row.companyId, at, user, action: 'outbox.discard', entity: `outbox:${row.type}:${row.idempotencyKey}`,
      before: { status: row.status, rejection: row.rejection, payload: row.payload }, after: { status: after.status },
      reason: row.rejection?.message ?? '', authorizedBy
    });
  });
  await useConnection.getState().refreshPending();
  return { ok: true };
}

export const listOutbox = () => db.outbox.orderBy('id').toArray();
