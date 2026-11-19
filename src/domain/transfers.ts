export interface TransferLine { productId: string; requested: number; shipped: number }
export interface TransferGuide { id: string; createdAt: string; shippedBy?: string; note?: string }
export interface ReceptionGuide {
  id: string; createdAt: string; receivedBy?: string; note?: string;
  lines: Array<{ productId: string; qty: number }>;
}
export interface Transfer {
  id: string;
  createdAt: string;
  requester?: string;
  supplier?: string;
  /** Nombre de la bodega surtidora cuando es del backend (`supplier` = «KOSU/KOBO»). */
  supplierName?: string;
  requestedBy?: string;
  /** KOFU del solicitante y folio de 10 dígitos que se graba en el servidor (`POST /pedidos/`). */
  requestedByCode?: string;
  folio?: string;
  note?: string;
  lines: TransferLine[];
  transferGuide: TransferGuide | null;
  receptionGuides: ReceptionGuide[];
}
export type TransferStatus = 'solicitud' | 'en_transito' | 'recepcion_parcial' | 'recibida';

export function transferReceivedFor(productId: string, t: Transfer): number {
  return t.receptionGuides.reduce(
    (sum, g) => sum + g.lines.reduce((s, l) => s + (l.productId === productId ? l.qty : 0), 0),
    0
  );
}

export function transferTotals(t: Transfer) {
  const requested = t.lines.reduce((s, l) => s + l.requested, 0);
  const shipped = t.lines.reduce((s, l) => s + l.shipped, 0);
  const received = t.lines.reduce((s, l) => s + transferReceivedFor(l.productId, t), 0);
  return { requested, shipped, received, pending: Math.max(0, shipped - received) };
}

export function transferStatus(t: Transfer): TransferStatus {
  if (!t.transferGuide) return 'solicitud';
  const totals = transferTotals(t);
  if (totals.received <= 0) return 'en_transito';
  return totals.pending === 0 ? 'recibida' : 'recepcion_parcial';
}

/** La surtidora genera la guía: solo sobre pedidos por surtir dirigidos a su sucursal. */
export function canFulfillTransfer(t: Transfer, branch: string): boolean {
  return transferStatus(t) === 'solicitud' && t.supplier === branch;
}

/** La solicitante recibe: solo con guía de traslado y mercancía aún pendiente. */
export function canReceiveTransfer(t: Transfer, branch: string): boolean {
  const st = transferStatus(t);
  return !!t.transferGuide && (st === 'en_transito' || st === 'recepcion_parcial') && t.requester === branch;
}

/** Tareas propias de la sucursal activa (surtir o recibir). */
export const transferTasks = (list: Transfer[], branch: string) =>
  list.filter((t) => canFulfillTransfer(t, branch) || canReceiveTransfer(t, branch)).length;

/** Mensaje de «qué sigue» según el estado y la sucursal que consulta. */
export function transferNextStep(t: Transfer, branch: string): string {
  const st = transferStatus(t);
  if (st === 'recibida') return 'Documento cerrado: la mercancía fue recibida completa.';
  if (st === 'solicitud') return t.supplier === branch ? 'Este pedido te toca surtirlo: genera la guía de traslado.' : 'Aquí solo puedes consultar el documento. Espera a que la bodega surtidora genere la guía.';
  return t.requester === branch ? 'La mercancía va en camino: registra la recepción al recibirla.' : 'Aquí solo puedes consultar el documento. La sucursal solicitante registrará la recepción.';
}
