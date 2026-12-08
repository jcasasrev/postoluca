import { monotonicFactory } from 'ulid';
import type { GuiaLinea, GuiaTraslado } from '../api/guias';
import { evaluarRecepcion, lineKey } from '../domain/guiaRecepcion';
import { db } from './db';
import { enqueue, retry } from './outbox';
import { repos } from './repositories';
import { atomic } from './tx';
import type { BranchKey, GuiaRecepcion } from './types';

const ulid = monotonicFactory();

export interface RegistrarRecepcionInput {
  companyId: string;
  /** Sucursal activa (el folio de recepción es por empresa). */
  branch: BranchKey;
  guia: GuiaTraslado;
  lineas: GuiaLinea[];
  /** Cantidad capturada por partida (clave `lineKey`). */
  capturado: Record<string, string>;
  nota?: string;
  receivedBy: string;
  receivedByCode?: string;
}

export type RegistrarRecepcionResult =
  | { ok: true; recepcion: GuiaRecepcion }
  | { ok: false; reason: 'invalid' | 'motivo' | 'duplicada'; error: string };

export const recepcionDe = (companyId: string, idmaeedo: number) => db.guiaRecepciones.get([companyId, idmaeedo]);
export const recepcionesDe = (companyId: string) => db.guiaRecepciones.where('companyId').equals(companyId).toArray();

/** Registra (una sola vez por guía) lo recibido: de 0 a la cantidad de la guía por partida; con faltantes exige motivo. Queda auditado. */
export const registrarRecepcion = (input: RegistrarRecepcionInput) => atomic(() => registrarRecepcionTx(input));

export const recepcionKey = (companyId: string, idmaeedo: number) => `reception:${companyId}:${idmaeedo}`;

async function registrarRecepcionTx(input: RegistrarRecepcionInput): Promise<RegistrarRecepcionResult> {
  const ev = evaluarRecepcion(input.lineas, input.capturado);
  if (!ev.completo) return { ok: false, reason: 'invalid', error: Object.values(ev.errores)[0] ?? 'Captura la cantidad recibida de todas las partidas.' };
  const nota = input.nota?.trim() ?? '';
  if (ev.requiereMotivo && !nota) return { ok: false, reason: 'motivo', error: 'Indica el motivo de la diferencia.' };
  if (await recepcionDe(input.companyId, input.guia.idmaeedo)) return { ok: false, reason: 'duplicada', error: 'Esta guía ya tiene recepción registrada.' };
  const recepcion: GuiaRecepcion = {
    companyId: input.companyId, idmaeedo: input.guia.idmaeedo, folio: input.guia.folio, sucursal: input.guia.sucursal, fecha: input.guia.fecha,
    lineas: input.lineas.map((l) => ({ idmaeddo: l.idmaeddo, codigo: l.codigo, descripcion: l.descripcion, unidad: l.unidad, esperada: l.cantidad, recibida: ev.recibidas[lineKey(l)] ?? 0 })),
    estado: ev.estado, folioRecepcion: await repos.folio.next(input.companyId, input.branch, 'reception'), ...(nota ? { nota } : {}), receivedBy: input.receivedBy, receivedByCode: input.receivedByCode, receivedAt: new Date().toISOString()
  };
  await db.guiaRecepciones.add(recepcion);
  await db.audit.add({
    id: ulid(), companyId: input.companyId, at: recepcion.receivedAt, user: input.receivedBy, action: 'guia_receive', entity: input.guia.folio,
    before: { esperadas: ev.esperadas }, after: { recibidas: ev.recibidasTotal, estado: ev.estado }, reason: nota, authorizedBy: ''
  });
  await enqueue({ type: 'reception', companyId: input.companyId, idempotencyKey: recepcionKey(input.companyId, input.guia.idmaeedo), payload: { idmaeedo: input.guia.idmaeedo, cashier: input.receivedBy, cashierCode: input.receivedByCode } });
  return { ok: true, recepcion };
}

/** Estado de envío al servidor de cada recepción (por IDMAEEDO), tomado de la outbox. */
export interface EnvioRecepcion { status: 'pending' | 'rejected' | 'done' | 'cancelled'; message?: string }
export async function enviosDe(companyId: string, idmaeedos: number[]): Promise<Map<number, EnvioRecepcion>> {
  const out = new Map<number, EnvioRecepcion>();
  for (const id of idmaeedos) {
    const row = await db.outbox.where('idempotencyKey').equals(recepcionKey(companyId, id)).first();
    if (row) out.set(id, { status: row.status, message: row.rejection?.message ?? row.lastError });
  }
  return out;
}

/** Reintenta el envío: si la fila fue rechazada la reactiva; si nunca se encoló (recepción anterior al envío), la encola. */
export async function reenviarRecepcion(companyId: string, idmaeedo: number): Promise<void> {
  const row = await db.outbox.where('idempotencyKey').equals(recepcionKey(companyId, idmaeedo)).first();
  if (row) { if (row.status === 'rejected') await retry(row.id); return; }
  const r = await recepcionDe(companyId, idmaeedo);
  if (!r) return;
  if (!r.folioRecepcion) await db.guiaRecepciones.put({ ...r, folioRecepcion: await repos.folio.next(companyId, 'principal', 'reception') });
  await enqueue({ type: 'reception', companyId, idempotencyKey: recepcionKey(companyId, idmaeedo), payload: { idmaeedo, cashier: r.receivedBy, cashierCode: r.receivedByCode } });
}
