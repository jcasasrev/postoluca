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
  requestedBy?: string;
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
