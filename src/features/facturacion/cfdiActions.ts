import { ulid } from 'ulid';
import { db } from '../../data/db';
import { repos } from '../../data/repositories';
import type { InvoiceDoc } from '../../data/types';
import { buildCfdiModel, type CfdiModel } from '../../domain/cfdiPdf';
import { buildCfdiXml, cfdiXmlFileName } from '../../domain/cfdiXml';
import { enqueue } from '../../data/outbox';
import { netTotal } from '../../domain/returns';
import type { useSaleContext } from '../venta/useSaleContext';
import { printCfdiPdf } from './cfdiPdf';

type Ctx = ReturnType<typeof useSaleContext>;

/** Arma el modelo imprimible del comprobante con sus ventas, claves SAT del catálogo y datos fiscales del cliente. */
export async function loadCfdiModel(ctx: Ctx, doc: InvoiceDoc): Promise<CfdiModel> {
  const sales = (await Promise.all(doc.saleIds.map((id) => repos.sale.byId(ctx.companyId, id)))).filter((s) => !!s);
  const sat = new Map<string, { key?: string; unit?: string }>();
  for (const id of new Set(sales.flatMap((s) => s!.lines.map((l) => l.productId)))) {
    const p = await repos.product.byId(ctx.companyId, id);
    if (p) sat.set(id, { key: p.satKey, unit: p.satUnit });
  }
  const customer = doc.kind === 'global' || !sales[0] ? undefined : await repos.customer.byId(ctx.companyId, sales[0].customerId);
  const origin = doc.kind === 'credit_note' && doc.relatedTo ? await repos.invoice.byId(ctx.companyId, doc.relatedTo) : undefined;
  const pay = doc.kind === 'payment' && doc.paymentIds?.[0] ? await repos.payment.byId(ctx.companyId, doc.paymentIds[0]) : undefined;
  const related = doc.kind === 'payment' && doc.relatedTo ? await repos.invoice.byId(ctx.companyId, doc.relatedTo) : undefined;
  return buildCfdiModel({
    paymentOf: pay && related ? { createdAt: pay.createdAt, method: pay.method, amount: pay.amount, balanceBefore: pay.balanceBefore, balanceAfter: pay.balanceAfter, invoice: { id: related.id, uuid: related.uuid, payMethod: related.payMethod } } : undefined,
    doc, company: ctx.company, branchName: ctx.company.branches.find((b) => b.key === doc.branch)?.name ?? ctx.branch?.name ?? '',
    sales: sales as NonNullable<(typeof sales)[number]>[], netTotal, sat, customer,
    origin: origin ? { id: origin.id, uuid: origin.uuid, kind: origin.kind, name: origin.name, rfc: origin.rfc, cfdiUse: origin.cfdiUse, payMethod: origin.payMethod, payForm: origin.payForm, day: origin.day } : undefined
  });
}

const audit = (ctx: Ctx, doc: InvoiceDoc, action: string) =>
  db.audit.add({ id: ulid(), companyId: ctx.companyId, at: new Date().toISOString(), user: ctx.user.name, action, entity: doc.id, before: null, after: doc.uuid, reason: 'PDF de CFDI', authorizedBy: '' });

/** Descarga el XML del CFDI. Mientras el timbrado sea simulado, el archivo va sin sello ni timbre y sin valor fiscal. */
export async function downloadInvoiceXml(ctx: Ctx, doc: InvoiceDoc): Promise<void> {
  const m = await loadCfdiModel(ctx, doc);
  const url = URL.createObjectURL(new Blob([buildCfdiXml(m)], { type: 'application/xml;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = cfdiXmlFileName(m); a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  await audit(ctx, doc, 'cfdi_xml_download');
}

export const EMAIL_RE = /^\S+@\S+\.\S+$/;

/**
 * Pide el envío del CFDI (XML + PDF) por correo. El POS no manda correo: la solicitud entra a la cola de sincronización
 * (funciona sin conexión) y la atiende el sistema actual al sincronizar. Devuelve false si el correo no es válido.
 */
export async function emailInvoice(ctx: Ctx, doc: InvoiceDoc, to: string, message = ''): Promise<boolean> {
  const email = to.trim();
  if (!EMAIL_RE.test(email)) return false;
  const m = await loadCfdiModel(ctx, doc);
  await enqueue({
    type: 'invoice', companyId: ctx.companyId,
    payload: { action: 'email', invoiceId: doc.id, uuid: doc.uuid, to: email, message: message.trim(), attachments: ['xml', 'pdf'], xml: buildCfdiXml(m) }
  });
  await audit(ctx, doc, 'cfdi_email_request');
  return true;
}

/** Devuelve false si el navegador bloqueó la ventana emergente. */
export async function printInvoicePdf(ctx: Ctx, doc: InvoiceDoc): Promise<boolean> {
  const ok = await printCfdiPdf(await loadCfdiModel(ctx, doc));
  await audit(ctx, doc, 'cfdi_pdf_print');
  return ok;
}
