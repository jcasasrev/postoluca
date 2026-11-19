import { pagoBody, type PagoBody, type PagoContext } from '../api/pagoBody';
import { REJECTIONS } from './legacySim';
import type { RowSender } from './outbox';
import { repos } from './repositories';
import { classifySendError } from './saleSender';

export interface PaymentSenderDeps {
  crearPago(body: PagoBody, idempotencyKey: string): Promise<{ duplicate: boolean; serverFolio?: string }>;
  context(): Omit<PagoContext, 'cajero' | 'kofu'>;
}

/**
 * Enviador de abonos y anticipos a `POST /pagos/`. El cuerpo se arma desde el pago guardado (fuente de verdad local), de modo que
 * reenviar manda siempre lo mismo con la misma `Idempotency-Key`.
 */
export function createPaymentSender(deps: PaymentSenderDeps): RowSender {
  return async (row) => {
    const p = row.payload as { paymentId?: string; paymentIds?: string[]; cashier?: string; cashierCode?: string };
    const ids = p.paymentIds ?? (p.paymentId ? [p.paymentId] : []);
    const found = await Promise.all(ids.map((id) => repos.payment.byId(row.companyId, id)));
    const payments = found.filter((x): x is NonNullable<typeof x> => !!x);
    // Sin algún pago local no se puede armar la cobranza completa: se rechaza visible en vez de reintentar para siempre.
    if (!payments.length || payments.length !== ids.length) return { kind: 'rejected', rejection: { ...REJECTIONS.INVALID, message: `No se encontró el pago ${ids.join(', ')} en este equipo.` } };
    try {
      const r = await deps.crearPago(pagoBody(payments, { ...deps.context(), cajero: p.cashier ?? payments[0].cashier ?? '', kofu: p.cashierCode ?? '' }), row.idempotencyKey);
      return { kind: 'ok', serverRef: r.serverFolio ?? (r.duplicate ? 'duplicado' : undefined) };
    } catch (e) {
      return classifySendError(e);
    }
  };
}
