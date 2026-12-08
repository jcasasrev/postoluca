import type { OutboxRow } from './db';

export interface LegacyRejection {
  code: 'STOCK' | 'CREDIT' | 'FOLIO' | 'SERVER' | 'INVALID' | 'MISSING';
  message: string;
  action: string;
}

interface SalePayload {
  simulateReject?: LegacyRejection['code'];
  lines?: Array<{ productId: string; qty: number; stockBefore?: number; service?: boolean }>;
}

export const REJECTIONS: Record<LegacyRejection['code'], LegacyRejection> = {
  STOCK: {
    code: 'STOCK',
    message: 'Existencias insuficientes en el sistema actual.',
    action: 'Refresca el inventario y ajusta la cantidad, o cancela el ticket.'
  },
  CREDIT: {
    code: 'CREDIT',
    message: 'El sistema actual rechazó el crédito: límite excedido o cliente bloqueado.',
    action: 'Cobra de otra forma. El rechazo del sistema actual es definitivo.'
  },
  FOLIO: {
    code: 'FOLIO',
    message: 'No hay folio disponible para esta serie.',
    action: 'Reintenta; si persiste, avisa al administrador.'
  },
  SERVER: {
    code: 'SERVER',
    message: 'El servidor no pudo guardar la venta después de varios intentos.',
    action: 'La venta sigue guardada en este equipo. Reintenta más tarde o avisa al administrador; no se descarta.'
  },
  INVALID: {
    code: 'INVALID',
    message: 'El servidor no aceptó los datos de la venta.',
    action: 'La venta sigue guardada en este equipo. Avisa al administrador con el folio para revisar el rechazo.'
  },
  MISSING: {
    code: 'MISSING',
    message: 'La operación ya no está en este equipo; no se envió al servidor.',
    action: 'Verifica en el sistema actual si existe; si no, descártala con autorización de gerente y vuelve a capturarla.'
  }
};

/** Mismos rechazos con el texto para pagos (abonos a crédito y apartados). */
export const PAYMENT_REJECTIONS: Pick<Record<LegacyRejection['code'], LegacyRejection>, 'SERVER' | 'INVALID' | 'MISSING'> = {
  SERVER: {
    code: 'SERVER',
    message: 'El servidor no pudo guardar el pago después de varios intentos.',
    action: 'El pago sigue guardado en este equipo. Reintenta más tarde o avisa al administrador; no se descarta.'
  },
  INVALID: {
    code: 'INVALID',
    message: 'El servidor no aceptó los datos del pago.',
    action: 'El pago sigue guardado en este equipo. Avisa al administrador con el folio para revisar el rechazo.'
  },
  MISSING: {
    code: 'MISSING',
    message: 'El pago ya no está en este equipo; no se envió al servidor.',
    action: 'Verifica el abono en el sistema actual; si no existe, descártalo con autorización de gerente y vuelve a capturarlo.'
  }
};

/** Simula las validaciones del sistema actual (stock, crédito, folio). Devuelve el rechazo o null. */
export function legacyValidate(row: OutboxRow): LegacyRejection | null {
  const payload = (row.payload ?? {}) as SalePayload;
  if (payload.simulateReject) return REJECTIONS[payload.simulateReject];
  if (row.type === 'sale') {
    const short = payload.lines?.some(
      (l) => !l.service && l.stockBefore !== undefined && l.qty > l.stockBefore
    );
    if (short) return REJECTIONS.STOCK;
  }
  return null;
}
