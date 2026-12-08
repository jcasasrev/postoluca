import { recepcionBody, type RecepcionBody } from '../api/recepcionBody';
import type { VentaContext } from '../api/ventaBody';
import { db } from './db';
import { REJECTIONS } from './legacySim';
import type { RowSender } from './outbox';
import { classifySendError } from './saleSender';

export interface RecepcionSenderDeps {
  crearRecepcion(body: RecepcionBody, idempotencyKey: string): Promise<{ duplicate: boolean; serverFolio?: string }>;
  context(): Omit<VentaContext, 'cajero' | 'kofu'>;
}

/**
 * Enviador de recepciones de guías a `POST /recepciones/`. El cuerpo se arma desde la recepción guardada (fuente de verdad local):
 * reenviar manda siempre lo mismo con la misma `Idempotency-Key`. Al grabarse se marca `sentAt` y el folio del servidor.
 */
export function createRecepcionSender(deps: RecepcionSenderDeps): RowSender {
  return async (row) => {
    const p = row.payload as { idmaeedo: number; cashier?: string; cashierCode?: string };
    const r = await db.guiaRecepciones.get([row.companyId, p.idmaeedo]);
    if (!r || !r.folioRecepcion) return { kind: 'rejected', rejection: { ...REJECTIONS.INVALID, message: `No se encontró la recepción de la guía ${p.idmaeedo} en este equipo.` } };
    const body = recepcionBody(
      { folio: r.folioRecepcion, receivedAt: r.receivedAt, idmaeedo: r.idmaeedo, guiaFolio: r.folio, guiaFecha: r.fecha, origenSucursal: r.sucursal, estado: r.estado, note: r.nota ?? '', lines: r.lineas },
      { ...deps.context(), cajero: p.cashier ?? r.receivedBy, kofu: p.cashierCode ?? r.receivedByCode ?? '' }
    );
    try {
      const res = await deps.crearRecepcion(body, row.idempotencyKey);
      await db.guiaRecepciones.put({ ...r, sentAt: new Date().toISOString(), serverFolio: res.serverFolio });
      return { kind: 'ok', serverRef: res.serverFolio ?? (res.duplicate ? 'duplicado' : undefined) };
    } catch (e) {
      return classifySendError(e);
    }
  };
}
