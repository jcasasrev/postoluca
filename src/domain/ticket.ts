import { formatMoney, splitIva } from './money';
import type { Tender } from './payment';

export const TICKET_COLUMNS = 48;

export interface TicketInput {
  legalName: string;
  rfc: string;
  branchName: string;
  register: string;
  cashier: string;
  folio: string;
  date: Date;
  customerName: string;
  lines: Array<{ name: string; qty: number; unitPrice: number; discount?: number }>;
  payments: Tender[];
  change: number;
}

const METHOD_LABEL = { cash: 'Efectivo', card: 'Tarjeta', transfer: 'Transferencia' } as const;

function wrap(text: string, width = TICKET_COLUMNS): string[] {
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

const center = (text: string) => wrap(text).map((l) => ' '.repeat(Math.floor((TICKET_COLUMNS - l.length) / 2)) + l);
const row = (left: string, right: string) =>
  left.slice(0, TICKET_COLUMNS - right.length - 1).padEnd(TICKET_COLUMNS - right.length) + right;
const rule = () => '-'.repeat(TICKET_COLUMNS);

const dateFmt = new Intl.DateTimeFormat('es-MX', { dateStyle: 'short', timeStyle: 'short', hour12: false });

/** Ticket térmico de 80 mm / 48 columnas (AGENTS.md §8.5). */
export function renderTicket(t: TicketInput): string[] {
  const total = t.lines.reduce((s, l) => s + l.qty * l.unitPrice - (l.discount ?? 0), 0);
  const { iva } = splitIva(total);
  const out: string[] = [
    ...center(t.legalName), ...center('RFC ' + t.rfc), ...center(t.branchName), rule(),
    row('Folio: ' + t.folio, dateFmt.format(t.date)),
    ...wrap(`${t.register} · Cajero: ${t.cashier}`),
    ...wrap('Cliente: ' + t.customerName), rule()
  ];
  for (const l of t.lines) {
    out.push(...wrap(l.name));
    out.push(row(`  ${l.qty} x ${formatMoney(l.unitPrice)}`, formatMoney(l.qty * l.unitPrice)));
    if (l.discount) out.push(row('  Descuento promoción', `-${formatMoney(l.discount)}`));
  }
  out.push(rule(), row('IVA 16% incluido', formatMoney(iva)), row('TOTAL', formatMoney(total)));
  for (const p of t.payments.filter((x) => x.amount > 0)) out.push(row(METHOD_LABEL[p.method], formatMoney(p.amount)));
  if (t.change > 0) out.push(row('Cambio', formatMoney(t.change)));
  out.push(rule(), ...center('Gracias por su compra'), ...center('Este ticket no es un CFDI.'));
  return out;
}
