import { db } from '../../data/db';
import { printer, type PrintResult } from '../../data/printer';
import type { Payment } from '../../data/types';
import { renderPaymentReceipt } from '../../domain/ticket';
import { usePrinter } from '../../stores/printerStatus';
import type { useSaleContext } from '../venta/useSaleContext';
import { ulid } from 'ulid';

type Ctx = ReturnType<typeof useSaleContext>;

/**
 * Imprime el comprobante de pago al cliente (una hoja aunque el pago se aplique a varias cuentas).
 * Abre el cajón si se cobró en efectivo. Si la impresora falla, el trabajo queda en la cola de impresión.
 */
export async function printPaymentReceipt(ctx: Ctx, payments: Payment[], opts: { reprint?: boolean } = {}): Promise<PrintResult> {
  const first = payments[0];
  const lines = renderPaymentReceipt({
    legalName: ctx.company.legal, rfc: ctx.company.rfc, branchName: ctx.branch?.name ?? '', register: ctx.branch?.register ?? '',
    cashier: ctx.user.name, date: new Date(first.createdAt), customerName: first.customerName, methodLabel: first.methodLabel,
    items: payments.map((p) => ({ folio: p.id, account: p.targetId, kind: p.type, before: p.balanceBefore, amount: p.amount, after: p.balanceAfter })),
    note: first.note || undefined, reprint: opts.reprint
  }, usePrinter.getState().columns);
  if (opts.reprint) {
    await db.audit.add({
      id: ulid(), companyId: ctx.companyId, at: new Date().toISOString(), user: ctx.user.name, action: 'reprint_receipt',
      entity: payments.map((p) => p.id).join(','), before: null, after: null, reason: 'Reimpresión de comprobante de pago', authorizedBy: ''
    });
  }
  return printer.print(lines, { openDrawer: !opts.reprint && payments.some((p) => p.method === 'cash') });
}
