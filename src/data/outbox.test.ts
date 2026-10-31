import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { drain, enqueue, retry } from './outbox';
import { useConnection } from '../stores/connection';

const okSale = { lines: [{ productId: 'b1', qty: 2, stockBefore: 38 }] };
const noStockSale = { lines: [{ productId: 'b8', qty: 5, stockBefore: 3 }] };

beforeEach(async () => {
  await db.outbox.clear();
  useConnection.getState().setOnline(true);
});

describe('outbox', () => {
  it('encolar con la misma idempotencyKey no duplica', async () => {
    await enqueue({ type: 'sale', companyId: 'bdc', payload: okSale, idempotencyKey: 'k1' });
    await enqueue({ type: 'sale', companyId: 'bdc', payload: okSale, idempotencyKey: 'k1' });
    expect(await db.outbox.count()).toBe(1);
  });

  it('enqueue asigna una llave ULID estable cuando no se da', async () => {
    const row = await enqueue({ type: 'sale', companyId: 'bdc', payload: okSale });
    expect(row.idempotencyKey).toMatch(/^[0-9A-Z]{26}$/);
  });

  it('drain sin conexión no procesa nada', async () => {
    await enqueue({ type: 'sale', companyId: 'bdc', payload: okSale });
    useConnection.getState().setOnline(false);
    const r = await drain();
    expect(r.ok).toEqual([]);
    expect(r.rejected).toEqual([]);
    expect((await db.outbox.toArray())[0].status).toBe('pending');
  });

  it('drain en línea marca como done las ventas aceptadas', async () => {
    await enqueue({ type: 'sale', companyId: 'bdc', payload: okSale });
    const r = await drain();
    expect(r.ok).toHaveLength(1);
    expect((await db.outbox.toArray())[0].status).toBe('done');
  });

  it('un rechazo por stock conserva la operación en la cola con su motivo', async () => {
    await enqueue({ type: 'sale', companyId: 'bdc', payload: noStockSale, idempotencyKey: 'k2' });
    const r = await drain();
    expect(r.rejected).toHaveLength(1);
    expect(r.rejected[0].rejection.code).toBe('STOCK');
    const rows = await db.outbox.toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe('rejected');
    expect(rows[0].rejection?.action).toBeTruthy();
  });

  it('retry devuelve una operación rechazada a pendiente', async () => {
    const row = await enqueue({ type: 'sale', companyId: 'bdc', payload: noStockSale });
    await drain();
    await retry(row.id);
    expect((await db.outbox.get(row.id))?.status).toBe('pending');
  });

  it('el contador de pendientes incluye pendientes y rechazadas', async () => {
    await enqueue({ type: 'sale', companyId: 'bdc', payload: noStockSale });
    await enqueue({ type: 'sale', companyId: 'bdc', payload: okSale });
    await drain();
    await useConnection.getState().refreshPending();
    expect(useConnection.getState().pending).toBe(1);
  });
});
