import { formatMoney, splitIva } from './money';
import type { Tender } from './payment';

/** Ancho por defecto (papel de 75 mm, área imprimible de 60 mm). Otras impresoras (p. ej. TM-U220D, 40) lo informan el servicio de impresión. */
export const TICKET_COLUMNS = 40;

export interface TicketInput {
  legalName: string;
  rfc: string;
  branchName: string;
  register: string;
  cashier: string;
  folio: string;
  date: Date;
  customerName: string;
  lines: Array<{ name: string; qty: number; unitPrice: number; discount?: number; listPrice?: number }>;
  payments: Tender[];
  change: number;
  /** Lista de precio del cliente (p. ej. «Taller 15%») para rotular el descuento. */
  priceListName?: string;
  /** Tipo de ticket: venta de contado (por defecto), venta a crédito, apartado o venta enviada a caja sin pago. */
  kind?: 'sale' | 'credit' | 'layaway' | 'caja';
  /** Enviar a caja: nombre de quien compra; se imprime al final del ticket. */
  observation?: string;
  /** Datos de la cuenta por cobrar (crédito/apartado); importes en centavos, fecha ISO `YYYY-MM-DD`. */
  account?: { terms?: string; dueDate?: string; methodLabel?: string; deposit?: number; balance?: number; customerBalance?: number };
}

const METHOD_LABEL = { cash: 'Efectivo', card: 'Tarjeta', transfer: 'Transferencia', voucher: 'Saldo a favor' } as const;

function wrap(text: string, width: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    let w = word;
    while (w.length > width) {
      if (line) { out.push(line); line = ''; }
      out.push(w.slice(0, width));
      w = w.slice(width);
    }
    if (!line) line = w;
    else if ((line + ' ' + w).length <= width) line += ' ' + w;
    else { out.push(line); line = w; }
  }
  if (line) out.push(line);
  return out;
}

const center = (text: string, w: number) => wrap(text, w).map((l) => ' '.repeat(Math.max(0, Math.floor((w - l.length) / 2))) + l);
const row = (left: string, right: string, w: number) =>
  left.slice(0, Math.max(0, w - right.length - 1)).padEnd(w - right.length) + right;
const rule = (w: number) => '-'.repeat(w);

const dateFmt = new Intl.DateTimeFormat('es-MX', { dateStyle: 'short', timeStyle: 'short', hour12: false });

export interface PaymentReceiptInput {
  legalName: string;
  rfc: string;
  branchName: string;
  register: string;
  cashier: string;
  date: Date;
  customerName: string;
  methodLabel: string;
  /** Un renglón por cuenta abonada (importes en centavos). */
  items: Array<{ folio: string; account: string; kind: 'layaway' | 'credit'; before: number; amount: number; after: number }>;
  note?: string;
  /** Copia reimpresa: se marca para distinguirla del original. */
  reprint?: boolean;
}

/** Comprobante de pago/abono para el cliente (crédito o apartado), mismo formato térmico que el ticket de venta. */
export function renderPaymentReceipt(t: PaymentReceiptInput, columns: number = TICKET_COLUMNS): string[] {
  const w = columns;
  const center_ = (s: string) => center(s, w), wrap_ = (s: string) => wrap(s, w), row_ = (l: string, r: string) => row(l, r, w), rule_ = () => rule(w);
  const total = t.items.reduce((s, i) => s + i.amount, 0);
  const out: string[] = [
    ...center_(t.legalName), ...center_('RFC ' + t.rfc), ...center_(t.branchName), rule_(),
    ...center_('COMPROBANTE DE PAGO'), ...(t.reprint ? center_('*** REIMPRESION ***') : []),
    row_('Fecha:', dateFmt.format(t.date)),
    ...wrap_(`${t.register} · Cajero: ${t.cashier}`),
    ...wrap_('Cliente: ' + t.customerName),
    row_('Forma de pago:', t.methodLabel), rule_()
  ];
  for (const i of t.items) {
    out.push(row_(`${i.kind === 'layaway' ? 'Apartado' : 'Crédito'} ${i.account}`, 'Rec. ' + i.folio));
    out.push(row_('  Saldo anterior', formatMoney(i.before)));
    out.push(row_('  Abono', formatMoney(i.amount)));
    out.push(row_('  Saldo restante', i.after > 0 ? formatMoney(i.after) : 'LIQUIDADO'));
  }
  out.push(rule_(), row_('TOTAL PAGADO', formatMoney(total)));
  if (t.note) out.push(...wrap_('Nota: ' + t.note));
  out.push(rule_(), ...center_('Gracias por su pago'), ...center_('Este comprobante no es un CFDI.'));
  return out;
}

export interface ReturnTicketInput {
  legalName: string; rfc: string; branchName: string; register: string; cashier: string;
  folio: string; saleId: string; date: Date; customerName: string; reason: string; authorizedBy: string;
  /** Partidas devueltas: `amount` = lo reembolsado de la partida (descuento ya prorrateado), en centavos. */
  lines: Array<{ name: string; qty: number; amount: number }>;
  total: number;
  /** Cómo se resolvió: reembolso (forma), saldo a favor (con vigencia ISO) o cambio de mercancía (folio de la venta y diferencia). */
  resolution: { kind: 'refund'; amount: number; methodLabel: string } | { kind: 'credit'; amount: number; expiresAt: string }
    | { kind: 'exchange'; saleFolio: string; settlement: 'refund' | 'collect' | 'even'; amount: number; methodLabel: string };
  creditNote?: boolean; reprint?: boolean;
}

/** Ticket de devolución (nota de crédito): 75 mm / 40 columnas, mismo encabezado que el de venta. */
export function renderReturnTicket(t: ReturnTicketInput, columns: number = TICKET_COLUMNS): string[] {
  const w = columns;
  const center_ = (s: string) => center(s, w), wrap_ = (s: string) => wrap(s, w), row_ = (l: string, r: string) => row(l, r, w), rule_ = () => rule(w);
  const r = t.resolution;
  const out: string[] = [
    ...center_(t.legalName), ...center_('RFC ' + t.rfc), ...center_(t.branchName), rule_(),
    ...center_('DEVOLUCION / NOTA DE CREDITO'), ...(t.reprint ? center_('*** REIMPRESION ***') : []), rule_(),
    row_('Folio: ' + t.folio, dateFmt.format(t.date)), row_('Ticket origen:', t.saleId),
    ...wrap_(`${t.register} · Cajero: ${t.cashier}`), ...wrap_('Cliente: ' + t.customerName), rule_()
  ];
  for (const l of t.lines) { out.push(...wrap_(l.name)); out.push(row_(`  ${l.qty} pza`, formatMoney(l.amount))); }
  out.push(rule_(), row_('TOTAL DEVUELTO', formatMoney(t.total)));
  if (t.reason) out.push(...wrap_('Motivo: ' + t.reason));
  if (t.authorizedBy) out.push(row_('Autorizó:', t.authorizedBy));
  out.push(rule_());
  if (r.kind === 'refund') out.push(row_(`Reembolso (${r.methodLabel})`, formatMoney(r.amount)));
  else if (r.kind === 'credit') {
    out.push(row_('Saldo a favor', formatMoney(r.amount)), row_('Vigencia:', new Intl.DateTimeFormat('es-MX', { dateStyle: 'short' }).format(new Date(r.expiresAt.slice(0, 10) + 'T12:00:00'))));
  } else {
    out.push(...wrap_('Cambio de mercancia, venta ' + r.saleFolio), row_('Aplicado a la venta', formatMoney(t.total - (r.settlement === 'refund' ? r.amount : 0))));
    if (r.settlement === 'refund') out.push(row_(`Reembolso (${r.methodLabel})`, formatMoney(r.amount)));
    if (r.settlement === 'collect') out.push(row_(`Diferencia cobrada (${r.methodLabel})`, formatMoney(r.amount)));
  }
  if (t.creditNote) out.push(rule_(), ...wrap_('Se generara nota de credito CFDI por el importe devuelto.'));
  out.push(rule_(), ...center_('Este ticket no es un CFDI.'));
  return out;
}

/** Ticket térmico de 75 mm (área 60 mm) / 40 columnas (AGENTS.md §8.5). */
export function renderTicket(t: TicketInput, columns: number = TICKET_COLUMNS): string[] {
  const w = columns;
  const center_ = (s: string) => center(s, w), wrap_ = (s: string) => wrap(s, w), row_ = (l: string, r: string) => row(l, r, w), rule_ = () => rule(w);
  const total = t.lines.reduce((s, l) => s + l.qty * l.unitPrice - (l.discount ?? 0), 0);
  const { iva } = splitIva(total);
  const kind = t.kind ?? 'sale';
  const acc = t.account ?? {};
  const dueFmt = (iso?: string) => (iso ? new Intl.DateTimeFormat('es-MX', { dateStyle: 'short' }).format(new Date(iso.slice(0, 10) + 'T12:00:00')) : '');
  const out: string[] = [
    ...center_(t.legalName), ...center_('RFC ' + t.rfc), ...center_(t.branchName), rule_(),
    ...(kind === 'credit' ? [...center_('VENTA A CREDITO'), rule_()] : kind === 'layaway' ? [...center_('APARTADO'), rule_()] : kind === 'caja' ? [...center_('PAGAR EN CAJA'), rule_()] : []),
    row_('Folio: ' + t.folio, dateFmt.format(t.date)),
    ...wrap_(`${t.register} · Cajero: ${t.cashier}`),
    ...wrap_('Cliente: ' + t.customerName), rule_()
  ];
  for (const l of t.lines) {
    out.push(...wrap_(l.name));
    const listed = l.listPrice && l.listPrice > l.unitPrice ? l.listPrice : l.unitPrice; // con descuento de lista se imprime el precio antes del descuento
    out.push(row_(`  ${l.qty} x ${formatMoney(listed)}`, formatMoney(l.qty * listed)));
    if (listed > l.unitPrice) out.push(row_(`  Descuento ${t.priceListName ?? 'cliente'}`, `-${formatMoney(l.qty * (listed - l.unitPrice))}`));
    if (l.discount) out.push(row_('  Descuento promoción', `-${formatMoney(l.discount)}`));
  }
  out.push(rule_(), row_('IVA 16% incluido', formatMoney(iva)), row_('TOTAL', formatMoney(total)));
  if (kind === 'credit') {
    out.push(rule_());
    if (acc.terms) out.push(...wrap_('Plazo: ' + acc.terms));
    if (acc.dueDate) out.push(row_('Vence:', dueFmt(acc.dueDate)));
    out.push(row_('Saldo de la venta', formatMoney(acc.balance ?? total)));
    if (acc.customerBalance !== undefined) out.push(row_('Saldo del cliente', formatMoney(acc.customerBalance)));
    out.push(
      ...wrap_(`Debo y pagare a la orden de ${t.legalName} la cantidad de ${formatMoney(acc.balance ?? total)} en la fecha indicada.`),
      '', '', rule_(), ...center_('Firma del cliente'), ...center_(t.customerName)
    );
  } else if (kind === 'layaway') {
    const paid = acc.deposit ?? 0;
    out.push(rule_(), row_(`Anticipo${acc.methodLabel ? ' (' + acc.methodLabel + ')' : ''}`, formatMoney(paid)),
      row_('Saldo pendiente', formatMoney(acc.balance ?? Math.max(0, total - paid))));
    if (acc.dueDate) out.push(row_('Fecha limite', dueFmt(acc.dueDate)));
    out.push(...wrap_('Sin recargos ni mora. El anticipo no se pierde. La mercancia queda reservada.'));
  } else if (kind === 'caja') {
    out.push(rule_(), row_('Por pagar en caja', formatMoney(total)), ...wrap_('Presente este ticket en caja para pagar.'));
  } else {
    for (const p of t.payments.filter((x) => x.amount > 0)) out.push(row_(p.method === 'voucher' && p.voucherId ? `Devolución ${p.voucherId}` : METHOD_LABEL[p.method], formatMoney(p.amount)));
    if (t.change > 0) out.push(row_('Cambio', formatMoney(t.change)));
  }
  out.push(rule_(), ...center_(kind === 'sale' ? 'Gracias por su compra' : 'Gracias por su preferencia'), ...center_('Este ticket no es un CFDI.'));
  if (kind === 'caja' && t.observation) out.push(rule_(), ...wrap_('Nombre de quien compra: ' + t.observation));
  return out;
}
