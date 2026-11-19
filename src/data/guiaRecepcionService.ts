import { monotonicFactory } from 'ulid';
import type { GuiaLinea, GuiaTraslado } from '../api/guias';
import { evaluarRecepcion, lineKey } from '../domain/guiaRecepcion';
import { db } from './db';
import type { GuiaRecepcion } from './types';

const ulid = monotonicFactory();

export interface RegistrarRecepcionInput {
  companyId: string;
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
export async function registrarRecepcion(input: RegistrarRecepcionInput): Promise<RegistrarRecepcionResult> {
  const ev = evaluarRecepcion(input.lineas, input.capturado);
  if (!ev.completo) return { ok: false, reason: 'invalid', error: Object.values(ev.errores)[0] ?? 'Captura la cantidad recibida de todas las partidas.' };
  const nota = input.nota?.trim() ?? '';
  if (ev.requiereMotivo && !nota) return { ok: false, reason: 'motivo', error: 'Indica el motivo de la diferencia.' };
  if (await recepcionDe(input.companyId, input.guia.idmaeedo)) return { ok: false, reason: 'duplicada', error: 'Esta guía ya tiene recepción registrada.' };
  const recepcion: GuiaRecepcion = {
    companyId: input.companyId, idmaeedo: input.guia.idmaeedo, folio: input.guia.folio, sucursal: input.guia.sucursal, fecha: input.guia.fecha,
    lineas: input.lineas.map((l) => ({ idmaeddo: l.idmaeddo, codigo: l.codigo, descripcion: l.descripcion, unidad: l.unidad, esperada: l.cantidad, recibida: ev.recibidas[lineKey(l)] ?? 0 })),
    estado: ev.estado, ...(nota ? { nota } : {}), receivedBy: input.receivedBy, receivedByCode: input.receivedByCode, receivedAt: new Date().toISOString()
  };
  await db.guiaRecepciones.add(recepcion);
  await db.audit.add({
    id: ulid(), companyId: input.companyId, at: recepcion.receivedAt, user: input.receivedBy, action: 'guia_receive', entity: input.guia.folio,
    before: { esperadas: ev.esperadas }, after: { recibidas: ev.recibidasTotal, estado: ev.estado }, reason: nota, authorizedBy: ''
  });
  return { ok: true, recepcion };
}
