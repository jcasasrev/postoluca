import type { DevolucionBody } from '../api/devolucionBody';
import { devolucionBody } from '../api/devolucionBody';
import type { VentaContext } from '../api/ventaBody';
import { REJECTIONS } from './legacySim';
import { turnoOf, type RowSender } from './outbox';
import { repos } from './repositories';
import { classifySendError } from './saleSender';

export interface ReturnSenderDeps {
  crearDevolucion(body: DevolucionBody, idempotencyKey: string): Promise<{ duplicate: boolean; serverFolio?: string }>;
  context(): Omit<VentaContext, 'cajero' | 'kofu'>;
}

/**
 * Enviador de devoluciones a `POST /devoluciones/`. El cuerpo se arma desde la devolución guardada (fuente de verdad local), de modo que
 * reenviar manda siempre lo mismo con la misma `Idempotency-Key`.
 */
export function createReturnSender(deps: ReturnSenderDeps): RowSender {
  return async (row) => {
    const p = row.payload as { returnId: string; cashier?: string; cashierCode?: string };
    const doc = await repos.return.byId(row.companyId, p.returnId);
    if (!doc) return { kind: 'rejected', rejection: { ...REJECTIONS.INVALID, message: `No se encontró la devolución ${p.returnId} en este equipo.` } };
    try {
      const r = await deps.crearDevolucion(devolucionBody(doc, { ...deps.context(), cajero: p.cashier ?? '', kofu: p.cashierCode ?? '', turno: turnoOf(row.payload) }), row.idempotencyKey);
      return { kind: 'ok', serverRef: r.serverFolio ?? (r.duplicate ? 'duplicado' : undefined) };
    } catch (e) {
      return classifySendError(e);
    }
  };
}
