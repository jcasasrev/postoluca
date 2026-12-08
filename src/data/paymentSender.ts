import { pagoBody, type PagoBody, type PagoContext } from '../api/pagoBody';
import { resolveIdmaeedo } from './idmaeedoResolver';
import { PAYMENT_REJECTIONS } from './legacySim';
import { turnoOf, type RowSender } from './outbox';
import { repos } from './repositories';
import { classifySendError } from './saleSender';

export interface PaymentSenderDeps {
  crearPago(body: PagoBody, idempotencyKey: string): Promise<{ duplicate: boolean; serverFolio?: string }>;
  context(): Omit<PagoContext, 'cajero' | 'kofu'>;
  /** Refresca la cartera del servidor (para conocer el IDMAEEDO de documentos recién creados en este POS); devuelve true si se actualizó. */
  refreshCartera?(): Promise<boolean>;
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
    let payments = found.filter((x): x is NonNullable<typeof x> => !!x);
    // Sin algún pago local no se puede armar la cobranza completa: se rechaza visible en vez de reintentar para siempre.
    if (!payments.length || payments.length !== ids.length) {
      const missing = ids.filter((_, i) => !found[i]);
      return { kind: 'rejected', rejection: { ...PAYMENT_REJECTIONS.MISSING, message: `El pago ${(missing.length ? missing : ids).join(', ')} ya no está en este equipo; no se envió al servidor.` } };
    }
    // Cada abono debe llevar el IDMAEEDO de su documento: si falta (documento creado en este POS) se resuelve con la cartera y se
    // guarda en el pago para que los reenvíos manden lo mismo. Nunca se envía null: si aún no aparece, se reintenta.
    const resolved: typeof payments = [];
    for (const pay of payments) {
      if (pay.idmaeedo !== undefined && pay.idmaeedo !== null && pay.idmaeedo !== '') { resolved.push(pay); continue; }
      const id = await resolveIdmaeedo(row.companyId, pay.targetId, deps.refreshCartera);
      if (id === undefined) return { kind: 'retry', error: `El documento ${pay.targetId} aún no aparece en el servidor (sin IDMAEEDO); se reintentará.` };
      const withId = { ...pay, idmaeedo: id };
      await repos.payment.save(withId);
      resolved.push(withId);
    }
    payments = resolved;
    try {
      const r = await deps.crearPago(pagoBody(payments, { ...deps.context(), cajero: p.cashier ?? payments[0].cashier ?? '', kofu: p.cashierCode ?? '', turno: turnoOf(row.payload) }), row.idempotencyKey);
      return { kind: 'ok', serverRef: r.serverFolio ?? (r.duplicate ? 'duplicado' : undefined) };
    } catch (e) {
      return classifySendError(e, PAYMENT_REJECTIONS.INVALID);
    }
  };
}
