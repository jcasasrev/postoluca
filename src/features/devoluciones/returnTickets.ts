import type { ReturnDoc, Sale } from '../../data/types';
import { renderReturnTicket, renderTicket } from '../../domain/ticket';
import { usePrinter } from '../../stores/printerStatus';
import type { useSaleContext } from '../venta/useSaleContext';

type Ctx = ReturnType<typeof useSaleContext>;
const METHOD = { cash: 'Efectivo', card: 'Tarjeta', transfer: 'Transferencia' } as const;
const methodLabel = (m: ReturnDoc['refundMethod']) => METHOD[m === 'card' || m === 'transfer' ? m : 'cash'];

/** Tickets de una devolución: la nota de crédito y, en un cambio de mercancía, la venta (2.º documento) del artículo nuevo. */
export function returnTickets(ctx: Ctx, doc: ReturnDoc, exchangeSale?: Sale, reprint = false): { ret: string[]; sale?: string[] } {
  const header = { legalName: ctx.company.legal, rfc: ctx.company.rfc, branchName: ctx.branch?.name ?? '', register: ctx.branch?.register ?? '', cashier: ctx.user.name };
  const columns = usePrinter.getState().columns;
  const s = doc.settlement ?? { kind: 'refund' as const, amount: doc.total };
  const payout = Math.max(0, s.amount - (doc.creditApplied ?? 0));
  const resolution = doc.resolution === 'credit' && doc.credit ? { kind: 'credit' as const, amount: doc.credit.amount, expiresAt: doc.credit.expiresAt }
    : doc.resolution === 'exchange' ? { kind: 'exchange' as const, saleFolio: doc.exchangeSaleId ?? '', settlement: s.kind, amount: s.amount, methodLabel: methodLabel(doc.refundMethod) }
    : { kind: 'refund' as const, amount: payout, methodLabel: methodLabel(doc.refundMethod) };
  const ret = renderReturnTicket({
    ...header, folio: doc.id, saleId: doc.saleId, date: new Date(doc.createdAt), customerName: doc.customer?.name ?? 'Público en general',
    reason: doc.reason, authorizedBy: doc.authorizedBy, total: doc.total, creditNote: doc.creditNoteRequired, reprint, resolution,
    lines: (doc.items ?? []).map((l) => ({ name: l.name, qty: l.qty, amount: l.price * l.qty - (l.discount ?? 0) }))
  }, columns);
  const sale = exchangeSale && renderTicket({
    ...header, folio: exchangeSale.id, date: new Date(exchangeSale.createdAt), customerName: exchangeSale.customerName,
    lines: exchangeSale.lines.map((l) => ({ name: l.name, qty: l.qty, unitPrice: l.price })), payments: exchangeSale.payments ?? [], change: 0
  }, columns);
  return { ret, sale };
}
