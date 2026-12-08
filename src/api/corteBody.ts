import { DENOMS } from '../domain/cash';
import type { CorteSnapshot } from '../data/types';
import type { VentaContext } from './ventaBody';

/**
 * Cuerpo de `POST /corte-caja/` (contrato SUPUESTO: se ajusta cuando se conozca el del backend; todo el mapeo vive aquí).
 * Corte Z de un turno: resumen de ventas por forma de pago, arqueo (esperado/contado/diferencia), denominaciones y movimientos. Importes en pesos.
 */
export interface CorteBody {
  folio: string; fecha: string; sucursal: string; bodega: string; caja: string; modalidad: string; cajero: string; kofu: string;
  tipo: 'CORTE_Z'; turno: number; apertura: string; cierre: string;
  resumen: {
    fondoinicial: number; ventas: number; tickets: number; efectivo: number; tarjeta: number; transferencia: number; credito: number; vale: number;
    devolucionesefectivo: number; retiros: number; depositos: number;
  };
  arqueo: { esperado: number; contado: number; diferencia: number; autorizadopor: string };
  denominaciones: Array<{ valor: number; cantidad: number }>;
  movimientos: Array<{ tipo: 'ENTRADA' | 'SALIDA'; monto: number; motivo: string; autorizadopor: string; fecha: string }>;
}

const pesos = (cents: number) => Math.round(cents) / 100;

export function corteBody(s: CorteSnapshot, ctx: VentaContext): CorteBody {
  return {
    folio: s.folio, fecha: s.closedAt, sucursal: ctx.kosu, bodega: ctx.kobo, caja: ctx.caja, modalidad: ctx.modalidad, cajero: ctx.cajero || s.cajero, kofu: ctx.kofu || s.kofu,
    tipo: 'CORTE_Z', turno: ctx.turno ?? s.number, apertura: s.openedAt, cierre: s.closedAt,
    resumen: {
      fondoinicial: pesos(s.opening), ventas: pesos(s.salesTotal), tickets: s.tickets, efectivo: pesos(s.cashSales), tarjeta: pesos(s.cardSales),
      transferencia: pesos(s.transferSales), credito: pesos(s.creditSales), vale: pesos(s.voucherSales), devolucionesefectivo: pesos(s.cashRefunds),
      retiros: pesos(s.withdrawals), depositos: pesos(s.deposits)
    },
    arqueo: { esperado: pesos(s.expected), contado: pesos(s.counted), diferencia: pesos(s.difference), autorizadopor: s.authorizedBy ?? '' },
    denominaciones: DENOMS.map((d, i) => ({ valor: pesos(d.value), cantidad: s.counts[i] ?? 0 })).filter((d) => d.cantidad > 0),
    movimientos: s.movements.map((m) => ({ tipo: m.kind === 'in' ? 'ENTRADA' : 'SALIDA', monto: pesos(m.amount), motivo: m.reason, autorizadopor: m.authorizedBy, fecha: m.at }))
  };
}
