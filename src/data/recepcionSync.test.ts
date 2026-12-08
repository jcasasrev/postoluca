import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/errors';
import { recepcionBody } from '../api/recepcionBody';
import { db } from './db';
import { enviosDe, recepcionDe, registrarRecepcion, reenviarRecepcion } from './guiaRecepcionService';
import { drain, setRecepcionSender } from './outbox';
import { createRecepcionSender } from './recepcionSender';
import { seedIfEmpty } from './seed';
import { useConnection } from '../stores/connection';

vi.mock('../api', () => ({ catalogSource: () => ({ companyId: 'bdc', kosu: '101', kobo: '101' }), API_MODE: 'api' }));

const ctx = { kosu: '101', kobo: '101', caja: 'C01', modalidad: 'X01' };
const crearRecepcion = vi.fn();
const guia = { idmaeedo: 77, folio: 'DGS0095555', fecha: '2026-11-17', sucursal: '100', elaboro: 'LSC', piezas: 12, partidas: 2 };
const lineas = [
  { idmaeddo: 1, codigo: 'A', descripcion: 'UNO', cantidad: 10, unidad: 'PZ' },
  { idmaeddo: 2, codigo: 'B', descripcion: 'DOS', cantidad: 2, unidad: 'PZ' }
];

beforeAll(async () => { await seedIfEmpty(); });
beforeEach(async () => {
  await db.outbox.clear(); await db.guiaRecepciones.clear();
  crearRecepcion.mockReset();
  useConnection.getState().setOnline(true);
});
afterEach(() => setRecepcionSender(null));

async function recibir(capturado: Record<string, string>, nota?: string) {
  setRecepcionSender(null); // sin envío automático: cada prueba llama a drain a mano
  const r = await registrarRecepcion({ companyId: 'bdc', branch: 'principal', guia, lineas, capturado, nota, receivedBy: 'Ana', receivedByCode: 'JCR' });
  if (!r.ok) throw new Error(r.error);
  setRecepcionSender(createRecepcionSender({ crearRecepcion, context: () => ctx }));
  return r.recepcion;
}

describe('cuerpo de POST /recepciones/', () => {
  it('lleva folio de 10 dígitos, guía, bodegas, kofu y solo las partidas recibidas', async () => {
    const r = await recibir({ '1': '8', '2': '0' }, 'no llegó B');
    expect(r.folioRecepcion).toMatch(/^\d{10}$/);
    const b = recepcionBody(
      { folio: r.folioRecepcion!, receivedAt: r.receivedAt, idmaeedo: r.idmaeedo, guiaFolio: r.folio, guiaFecha: r.fecha, origenSucursal: r.sucursal, estado: r.estado, note: r.nota ?? '', lines: r.lineas },
      { ...ctx, cajero: 'Ana', kofu: 'JCR' }
    );
    expect(b).toMatchObject({
      tipo: 'RECEPCION', estado: 'PARCIAL', nota: 'no llegó B', kofu: 'JCR', guia: { idmaeedo: 77, numdocumento: 'DGS0095555' },
      bodegaorigen: { sucursal: '100' }, bodegadestino: { sucursal: '101', bodega: '101' }
    });
    expect(b.partidas).toEqual([
      expect.objectContaining({ nulido: '00001', idmaeddo: 1, cantidadguia: 10, cantidadrecibida: 8, diferencia: 2 })
    ]);
  });

  it('omite las partidas con cantidad 0 y numera consecutivo las enviadas', async () => {
    const r = await recibir({ '1': '0', '2': '2' }, 'no llegó A');
    const b = recepcionBody(
      { folio: r.folioRecepcion!, receivedAt: r.receivedAt, idmaeedo: r.idmaeedo, guiaFolio: r.folio, guiaFecha: r.fecha, origenSucursal: r.sucursal, estado: r.estado, note: r.nota ?? '', lines: r.lineas },
      { ...ctx, cajero: 'Ana', kofu: 'JCR' }
    );
    expect(b.partidas).toEqual([expect.objectContaining({ nulido: '00001', idmaeddo: 2, cantidadrecibida: 2 })]);
    expect(r.lineas).toHaveLength(2); // lo local conserva la partida en 0
  });

  it('si nada llegó: estado SIN_RECIBIR y sin partidas', async () => {
    const r = await recibir({ '1': '0', '2': '0' }, 'no llegó nada');
    const b = recepcionBody(
      { folio: r.folioRecepcion!, receivedAt: r.receivedAt, idmaeedo: r.idmaeedo, guiaFolio: r.folio, guiaFecha: r.fecha, origenSucursal: r.sucursal, estado: r.estado, note: r.nota ?? '', lines: r.lineas },
      { ...ctx, cajero: 'Ana', kofu: 'JCR' }
    );
    expect(b).toMatchObject({ estado: 'SIN_RECIBIR', partidas: [] });
  });
});

describe('envío de recepciones desde la outbox', () => {
  it('éxito: queda enviada con la Idempotency-Key estable y marca sentAt', async () => {
    const r = await recibir({ '1': '10', '2': '2' });
    crearRecepcion.mockResolvedValue({ duplicate: false, serverFolio: 'REC-SRV' });
    const out = await drain();
    expect(out.ok).toHaveLength(1);
    expect(crearRecepcion).toHaveBeenCalledWith(expect.objectContaining({ folio: r.folioRecepcion, cajero: 'Ana', kofu: 'JCR' }), 'reception:bdc:77');
    expect(await db.outbox.toArray()).toMatchObject([{ type: 'reception', status: 'done', serverRef: 'REC-SRV' }]);
    expect(await recepcionDe('bdc', 77)).toMatchObject({ serverFolio: 'REC-SRV', sentAt: expect.any(String) });
  });

  it('sin red: sigue pendiente con el mismo folio y se reintenta', async () => {
    const r = await recibir({ '1': '10', '2': '2' });
    crearRecepcion.mockRejectedValue(new ApiError('network', 'Sin conexión con el servidor.'));
    expect((await drain()).stalled).toBe('network');
    expect((await db.outbox.toArray())[0]).toMatchObject({ status: 'pending' });
    expect((await recepcionDe('bdc', 77))?.sentAt).toBeUndefined();
    crearRecepcion.mockResolvedValue({ duplicate: false });
    await drain({ force: true });
    expect(crearRecepcion).toHaveBeenLastCalledWith(expect.objectContaining({ folio: r.folioRecepcion }), 'reception:bdc:77');
    expect((await enviosDe('bdc', [77])).get(77)?.status).toBe('done');
  });

  it('rechazo del servidor: queda rechazada y reenviar la reactiva', async () => {
    await recibir({ '1': '10', '2': '2' });
    crearRecepcion.mockRejectedValue(new ApiError('client', 'La guía ya fue recibida.', 409));
    const out = await drain();
    expect(out.rejected).toHaveLength(1);
    expect((await enviosDe('bdc', [77])).get(77)).toMatchObject({ status: 'rejected' });
    await reenviarRecepcion('bdc', 77);
    expect((await enviosDe('bdc', [77])).get(77)?.status).toBe('pending');
  });
});
