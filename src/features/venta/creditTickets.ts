import type { Layaway, Sale } from '../../data/types';
import type { CartLine } from '../../domain/types';
import { renderTicket } from '../../domain/ticket';
import { usePrinter } from '../../stores/printerStatus';
import type { useSaleContext } from './useSaleContext';

type Ctx = ReturnType<typeof useSaleContext>;

const header = (ctx: Ctx) => ({
  legalName: ctx.company.legal, rfc: ctx.company.rfc, branchName: ctx.branch?.name ?? '', register: ctx.branch?.register ?? '', cashier: ctx.user.name
});

/** Ticket de una venta a crédito recién guardada (`customerBalance` = saldo total del cliente después de la venta). */
export function creditTicket(ctx: Ctx, sale: Sale, customerBalance: number, priceListName?: string, folio = sale.nudo ?? sale.id): string[] {
  return renderTicket({
    ...header(ctx), folio, date: new Date(sale.createdAt), customerName: sale.customerName, kind: 'credit',
    lines: sale.lines.map((l) => ({ name: l.name, qty: l.qty, unitPrice: l.price, discount: l.discount, listPrice: l.listPrice })),
    priceListName, payments: [], change: 0,
    account: { terms: sale.methodLabel, dueDate: sale.creditDue, balance: sale.creditBalance ?? sale.total, customerBalance }
  }, usePrinter.getState().columns);
}

/**
 * Ticket de un apartado recién creado. El apartado guarda el precio neto por pieza; el precio de lista (descuento de taller)
 * se toma de las partidas del carrito capturadas antes de vaciarlo.
 */
export function layawayTicket(ctx: Ctx, layaway: Layaway, cartLines: CartLine[], priceListName?: string): string[] {
  return renderTicket({
    ...header(ctx), folio: layaway.id, date: new Date(layaway.createdAt), customerName: layaway.customerName, kind: 'layaway',
    lines: layaway.lines.map((l) => {
      const listed = cartLines.find((c) => c.productId === l.productId)?.listPrice;
      return { name: l.name, qty: l.qty, unitPrice: l.price, listPrice: listed && listed > l.price ? listed : undefined };
    }),
    priceListName, payments: [], change: 0,
    account: { methodLabel: layaway.methodLabel, dueDate: layaway.dueDate, deposit: layaway.deposit, balance: layaway.balance }
  }, usePrinter.getState().columns);
}
