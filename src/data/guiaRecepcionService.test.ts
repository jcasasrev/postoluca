import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seedIfEmpty } from './seed';
import { db } from './db';
import { recepcionDe, registrarRecepcion } from './guiaRecepcionService';

const guia = { idmaeedo: 77, folio: 'DGS1', fecha: '2026-11-17', sucursal: '100', elaboro: 'LSC', piezas: 12, partidas: 2 };
const lineas = [
  { idmaeddo: 1, codigo: 'A', descripcion: 'UNO', cantidad: 10, unidad: 'PZ' },
  { idmaeddo: 2, codigo: 'B', descripcion: 'DOS', cantidad: 2, unidad: 'PZ' }
];
const base = { companyId: 'bdc', branch: 'principal' as const, guia, lineas, receivedBy: 'Ana', receivedByCode: 'JCR' };

beforeAll(async () => { await seedIfEmpty(); });
beforeEach(async () => { await db.guiaRecepciones.clear(); await db.audit.clear(); await db.outbox.clear(); });

describe('registrarRecepcion', () => {
  it('guarda lo recibido (igual) y audita', async () => {
    const r = await registrarRecepcion({ ...base, capturado: { '1': '10', '2': '2' } });
    expect(r.ok).toBe(true);
    expect((await recepcionDe('bdc', 77))?.estado).toBe('completa');
    expect(await db.audit.toArray()).toMatchObject([{ action: 'guia_receive', entity: 'DGS1' }]);
    expect(await db.outbox.toArray()).toMatchObject([{ type: 'reception', idempotencyKey: 'reception:bdc:77', status: 'pending' }]);
  });

  it('cantidad mayor a la guía se rechaza y no guarda', async () => {
    const r = await registrarRecepcion({ ...base, capturado: { '1': '11', '2': '2' } });
    expect(r).toMatchObject({ ok: false, reason: 'invalid' });
    expect(await recepcionDe('bdc', 77)).toBeUndefined();
  });

  it('con faltante exige motivo; con motivo queda parcial', async () => {
    const capturado = { '1': '5', '2': '0' };
    expect(await registrarRecepcion({ ...base, capturado })).toMatchObject({ ok: false, reason: 'motivo' });
    const r = await registrarRecepcion({ ...base, capturado, nota: 'caja dañada' });
    expect(r.ok && r.recepcion).toMatchObject({ estado: 'parcial', nota: 'caja dañada' });
  });

  it('no recibir nada se permite (con motivo) y queda sin_recibir', async () => {
    const r = await registrarRecepcion({ ...base, capturado: { '1': '0', '2': '0' }, nota: 'no llegó' });
    expect(r.ok && r.recepcion.estado).toBe('sin_recibir');
  });

  it('una guía se recibe una sola vez', async () => {
    await registrarRecepcion({ ...base, capturado: { '1': '10', '2': '2' } });
    expect(await registrarRecepcion({ ...base, capturado: { '1': '10', '2': '2' } })).toMatchObject({ ok: false, reason: 'duplicada' });
  });
});
