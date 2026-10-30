export type InvoiceStatus = 'Pendiente' | 'Facturado' | 'Global' | 'Cancelado';
export interface InvoiceTicket { id: string; status: InvoiceStatus; total: number }

export function eligibleForGlobal<T extends InvoiceTicket>(tickets: T[]): T[] {
  return tickets.filter((t) => t.status !== 'Cancelado' && t.status !== 'Facturado');
}

export function globalInvoiceHeader() {
  return { rfc: 'XAXX010101000', name: 'PUBLICO EN GENERAL', cfdiUse: 'S01', regime: '616', periodicity: '01' };
}
