import type { Payment } from '../data/types';

/** Contexto del equipo/usuario que graba el pago. */
export interface PagoContext {
  kosu: string; kobo: string; caja: string; modalidad: string; cajero: string; /** KOFU: código de funcionario del cajero. */ kofu: string;
  /** Turno elegido al iniciar sesión (`idTurno`); sin él se manda el contador local de aperturas. */
  turno?: number;
}

/**
 * Cuerpo de `POST /pagos/`: una cobranza del cliente que puede abonar a varios documentos (ventas a crédito o apartados). Importes en pesos.
 * El pago general (`forma`, `monto`, `banco`, `referencia`) es lo que se recibió; `pagos` reparte ese monto por documento,
 * cada uno con su `IDMAEEDO` (id del documento en el servidor). El enviador (`paymentSender`) lo resuelve y no envía si falta,
 * así que `null` solo queda como último recurso del tipo.
 */
export interface PagoBody {
  folio: string; fecha: string; sucursal: string; bodega: string; caja: string; modalidad: string; cajero: string; kofu: string; turno: number;
  concepto: 'ABONO';
  cliente: { codigo: string; nombre: string };
  forma: 'EFECTIVO' | 'TARJETA' | 'TRANSFERENCIA'; monto: number; banco?: string; referencia?: string; nota?: string;
  pagos: Array<{
    folio: string; IDMAEEDO: number | string | null; documento: string; tipo: 'CREDITO' | 'APARTADO';
    monto: number; importe: number; saldoanterior: number; saldo: number;
    /** Estado del documento tras el abono: 'C' si `saldo` queda en 0 (liquidado), 'P' si sigue con saldo. */
    espgdo: 'C' | 'P';
  }>;
}

const pesos = (cents: number) => Math.round(cents) / 100;
const FORMA = { cash: 'EFECTIVO', card: 'TARJETA', transfer: 'TRANSFERENCIA' } as const;

/**
 * Traduce una cobranza (los `Payment` locales que se registraron juntos, uno por documento) al contrato del backend.
 * El folio general es el del primer pago. Único punto a ajustar si cambian los nombres de campo.
 */
export function pagoBody(payments: Payment[], ctx: PagoContext): PagoBody {
  const first = payments[0];
  const method = first.method === 'card' || first.method === 'transfer' ? first.method : 'cash';
  const note = first.note?.trim();
  const total = payments.reduce((s, p) => s + p.amount, 0);
  return {
    folio: first.id, fecha: first.createdAt, sucursal: ctx.kosu, bodega: ctx.kobo, caja: ctx.caja, modalidad: ctx.modalidad, cajero: ctx.cajero, kofu: ctx.kofu,
    turno: ctx.turno ?? first.shiftNumber, concepto: 'ABONO',
    cliente: { codigo: first.customerId ?? '', nombre: first.customerName },
    forma: FORMA[method], monto: pesos(total),
    ...(method === 'card' && first.bank ? { banco: first.bank } : {}),
    ...(method !== 'cash' && first.reference?.trim() ? { referencia: first.reference.trim() } : {}),
    ...(note ? { nota: note } : {}),
    pagos: payments.map((p) => ({
      folio: p.id, IDMAEEDO: p.idmaeedo ?? null, documento: p.targetId, tipo: p.type === 'layaway' ? 'APARTADO' : 'CREDITO',
      monto: pesos(p.amount), importe: pesos(p.amount), saldoanterior: pesos(p.balanceBefore), saldo: pesos(p.balanceAfter),
      espgdo: p.balanceAfter > 0 ? 'P' : 'C'
    }))
  };
}
