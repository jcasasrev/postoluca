import { corteBody, type CorteBody } from '../api/corteBody';
import type { VentaContext } from '../api/ventaBody';
import { REJECTIONS } from './legacySim';
import { turnoOf, type RowSender } from './outbox';
import { classifySendError } from './saleSender';
import type { CorteSnapshot } from './types';

export interface CorteSenderDeps {
  crearCorte(body: CorteBody, idempotencyKey: string): Promise<{ duplicate: boolean; serverFolio?: string }>;
  context(): Omit<VentaContext, 'cajero' | 'kofu'>;
}

/**
 * Enviador del corte Z a `POST /corte-caja/`. El cuerpo se arma de la foto guardada en la fila (el turno local se sobrescribe al abrir
 * el siguiente), de modo que reenviar manda siempre lo mismo con la misma `Idempotency-Key`.
 */
export function createCorteSender(deps: CorteSenderDeps): RowSender {
  return async (row) => {
    const snap = (row.payload as { snapshot?: CorteSnapshot } | null)?.snapshot;
    if (!snap) return { kind: 'rejected', rejection: { ...REJECTIONS.INVALID, message: 'El corte no tiene datos para enviar.' } };
    const body = corteBody(snap, { ...deps.context(), cajero: snap.cajero, kofu: snap.kofu, turno: turnoOf(row.payload) });
    try {
      const r = await deps.crearCorte(body, row.idempotencyKey);
      return { kind: 'ok', serverRef: r.serverFolio ?? (r.duplicate ? 'duplicado' : undefined) };
    } catch (e) {
      return classifySendError(e);
    }
  };
}
