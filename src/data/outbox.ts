import { ulid } from 'ulid';
import { db, type OutboxRow } from './db';
import { legacyValidate, type LegacyRejection } from './legacySim';
import { useConnection } from '../stores/connection';

export type { LegacyRejection } from './legacySim';

export interface EnqueueInput {
  type: OutboxRow['type'];
  companyId: string;
  payload: unknown;
  idempotencyKey?: string;
}

export interface DrainResult {
  ok: OutboxRow[];
  rejected: Array<{ item: OutboxRow; rejection: LegacyRejection }>;
}

export async function enqueue(input: EnqueueInput): Promise<OutboxRow> {
  const idempotencyKey = input.idempotencyKey ?? ulid();
  const existing = await db.outbox.where('idempotencyKey').equals(idempotencyKey).first();
  if (existing) return existing;
  const row: OutboxRow = {
    id: ulid(), idempotencyKey, type: input.type, companyId: input.companyId, payload: input.payload,
    status: 'pending', createdAt: new Date().toISOString()
  };
  await db.outbox.add(row);
  await useConnection.getState().refreshPending();
  return row;
}

/** Drena la cola contra el "sistema actual" simulado. Un rechazo nunca descarta la operación. */
export async function drain(): Promise<DrainResult> {
  const result: DrainResult = { ok: [], rejected: [] };
  if (!useConnection.getState().online) return result;
  const rows = await db.outbox.where('status').equals('pending').sortBy('createdAt');
  for (const row of rows) {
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
  await db.outbox.put({ ...row, status: 'pending', rejection: undefined });
  await useConnection.getState().refreshPending();
}

export const listOutbox = () => db.outbox.orderBy('id').toArray();
