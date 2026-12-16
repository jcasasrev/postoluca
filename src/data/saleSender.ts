import { ApiError } from '../api/errors';
import { ventaBody, type VentaBody, type VentaContext } from '../api/ventaBody';
import { REJECTIONS, type LegacyRejection } from './legacySim';
import { turnoOf, type SaleSender, type SendResult } from './outbox';
import { repos } from './repositories';

/** Lo que el enviador necesita del backend y del equipo; se inyecta para no acoplar la capa de datos a la sesión. */
export interface SaleSenderDeps {
  crearVenta(body: VentaBody, idempotencyKey: string): Promise<{ duplicate: boolean; serverFolio?: string; serverId?: number | string; nudo?: string }>;
  context(): Omit<VentaContext, 'cajero' | 'kofu'>;
}

/**
 * Enviador de ventas a `POST /ventas/`. El cuerpo se arma desde la venta guardada (fuente de verdad local), de modo que reenviar
 * siempre manda lo mismo con la misma `Idempotency-Key`. Clasifica la respuesta para que `drain` decida: enviada, rechazada o reintentar.
 */
export function createSaleSender(deps: SaleSenderDeps): SaleSender {
  return async (row) => {
    const p = row.payload as { saleId: string; cashier?: string; cashierCode?: string };
    const sale = await repos.sale.byId(row.companyId, p.saleId);
    // Sin venta local no hay nada que enviar: se rechaza visible en vez de reintentar para siempre.
    if (!sale) return { kind: 'rejected', rejection: { ...REJECTIONS.MISSING, message: `La venta ${p.saleId} ya no está en este equipo; no se envió al servidor.` } };
    const body = ventaBody(sale, { ...deps.context(), cajero: p.cashier ?? '', kofu: p.cashierCode ?? '', turno: turnoOf(row.payload) });
    try {
      const r = await deps.crearVenta(body, row.idempotencyKey);
      // IDMAEEDO (lo usan los abonos) y NUDO (el folio que se imprime) se guardan en la venta si el servidor los devolvió.
      if (r.serverId !== undefined || r.nudo) {
        await repos.sale.save({
          ...((await repos.sale.byId(row.companyId, p.saleId)) ?? sale),
          ...(r.serverId !== undefined ? { idmaeedo: r.serverId } : {}), ...(r.nudo ? { nudo: r.nudo } : {})
        });
      }
      return { kind: 'ok', serverRef: r.nudo ?? r.serverFolio ?? (r.duplicate ? 'duplicado' : undefined) };
    } catch (e) {
      return classifySendError(e);
    }
  };
}

/** Clasifica un fallo al enviar a un endpoint: sesión, red/servidor (reintentar) o rechazo (visible, no se reintenta solo). Compartido por ventas y pagos. */
export function classifySendError(e: unknown, invalid: LegacyRejection = REJECTIONS.INVALID): SendResult {
  if (!(e instanceof ApiError)) return { kind: 'retry', error: e instanceof Error ? e.message : 'Error desconocido' };
  const detail = e.detail ? `${e.message} ${e.detail}` : e.message;
  if (e.kind === 'unauthorized') return { kind: 'unauthorized' };
  if (e.kind === 'network') return { kind: 'retry', error: detail };
  if (e.kind === 'server') return { kind: 'retry', error: detail, server: true };
  if (e.kind === 'rejected' && e.rejection) return { kind: 'rejected', rejection: e.rejection };
  return { kind: 'rejected', rejection: { ...invalid, message: e.detail ? `${invalid.message} (${e.detail})` : invalid.message } };
}
