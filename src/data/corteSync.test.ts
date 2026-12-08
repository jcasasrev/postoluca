import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/errors';
import { corteBody } from '../api/corteBody';
import { createCorteSender } from './corteSender';
import { db } from './db';
import { drain, retry, setCorteSender } from './outbox';
import { repos } from './repositories';
import { seedIfEmpty } from './seed';
import { cutZ, openShift, recordMovement, saveCounts } from './shiftService';
import type { CorteSnapshot } from './types';
import { useConnection } from '../stores/connection';

vi.mock('../api', () => ({ catalogSource: () => ({ companyId: 'bdc', kosu: '101', kobo: '101' }), API_MODE: 'api' }));

const ctx = { kosu: '101', kobo: '101', caja: 'C01', modalidad: 'X01' };
const crearCorte = vi.fn();

beforeAll(async () => { await seedIfEmpty(); });
beforeEach(async () => {
  await db.outbox.clear();
  crearCorte.mockReset();
  useConnection.getState().setOnline(true);
});
afterEach(() => setCorteSender(null));

/** Cierra el turno abierto de la sucursal (abre uno si hace falta) con un retiro y un conteo exacto; devuelve la foto encolada. */
async function cerrarTurno(): Promise<CorteSnapshot> {
  setCorteSender(null); // sin envío automático: cada prueba llama a drain a mano
  const cur = await repos.shift.get('bdc', 'principal');
  if (!cur?.open) expect(await openShift('bdc', 'principal', 100000)).toMatchObject({ ok: true });
  await recordMovement('bdc', 'principal', { kind: 'out', amount: 30000, reason: 'Bóveda', authorizedBy: 'G' });
  const s = (await repos.shift.get('bdc', 'principal'))!;
  const expected = s.opening + s.cashSales + (s.deposits ?? 0) - s.withdrawals - s.cashRefunds;
  // 11 denominaciones: se cubre el esperado con billetes de $1,000 y $500, $200, $100 y $50
  const counts = new Array(11).fill(0); let rest = expected;
  [100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50].forEach((v, i) => { counts[i] = Math.floor(rest / v); rest -= counts[i] * v; });
  await saveCounts('bdc', 'principal', counts);
  const r = await cutZ('bdc', 'principal', { cashier: 'Ana', cashierCode: 'JCR' });
  expect(r).toMatchObject({ ok: true, difference: 0 });
  const row = (await db.outbox.toArray()).filter((o) => o.type === 'shift').pop()!;
  setCorteSender(createCorteSender({ crearCorte, context: () => ctx }));
  return (row.payload as { snapshot: CorteSnapshot }).snapshot;
}

describe('cuerpo de POST /corte-caja/', () => {
  it('importes en pesos, folio de 10 dígitos, denominaciones > 0 y movimientos', async () => {
    const snap = await cerrarTurno();
    const b = corteBody(snap, { ...ctx, cajero: 'Ana', kofu: 'JCR' });
    expect(snap.folio).toMatch(/^\d{10}$/);
    expect(b).toMatchObject({ tipo: 'CORTE_Z', folio: snap.folio, sucursal: '101', caja: 'C01', cajero: 'Ana', kofu: 'JCR', turno: snap.number });
    expect(b.resumen.fondoinicial).toBe(snap.opening / 100);
    expect(b.resumen.retiros).toBe(snap.withdrawals / 100);
    expect(b.arqueo).toMatchObject({ esperado: snap.expected / 100, contado: snap.counted / 100, diferencia: 0 });
    expect(b.denominaciones.every((d) => d.cantidad > 0)).toBe(true);
    expect(b.movimientos).toMatchObject([{ tipo: 'SALIDA', monto: 300, motivo: 'Bóveda', autorizadopor: 'G' }]);
  });
});

describe('envío del corte desde la outbox', () => {
  it('éxito: queda enviado con la Idempotency-Key estable', async () => {
    const snap = await cerrarTurno();
    crearCorte.mockResolvedValue({ duplicate: false, serverFolio: 'CORTE-SRV' });
    const out = await drain();
    expect(out.ok.some((o) => o.type === 'shift')).toBe(true);
    expect(crearCorte).toHaveBeenCalledWith(expect.objectContaining({ folio: snap.folio, tipo: 'CORTE_Z' }), `corte:bdc:principal:${snap.number}`);
    expect((await db.outbox.toArray()).filter((o) => o.type === 'shift').pop()).toMatchObject({ status: 'done', serverRef: 'CORTE-SRV' });
  });

  it('sin red: sigue pendiente y reintenta con el mismo folio, aunque se abra otro turno', async () => {
    const snap = await cerrarTurno();
    crearCorte.mockRejectedValue(new ApiError('network', 'Sin conexión con el servidor.'));
    expect((await drain()).stalled).toBe('network');
    // el turno local se sobrescribe, pero el corte pendiente no cambia
    expect(await openShift('bdc', 'principal', 50000)).toMatchObject({ ok: true });
    crearCorte.mockResolvedValue({ duplicate: false });
    await drain({ force: true });
    expect(crearCorte).toHaveBeenLastCalledWith(expect.objectContaining({ folio: snap.folio, turno: snap.number }), `corte:bdc:principal:${snap.number}`);
  });

  it('rechazo del servidor: queda rechazado y reintentar lo reactiva', async () => {
    await cerrarTurno();
    crearCorte.mockRejectedValue(new ApiError('client', 'El turno ya tiene corte.', 409));
    const out = await drain();
    expect(out.rejected).toHaveLength(1);
    await retry(out.rejected[0].item.id);
    expect((await db.outbox.get(out.rejected[0].item.id))?.status).toBe('pending');
  });
});
