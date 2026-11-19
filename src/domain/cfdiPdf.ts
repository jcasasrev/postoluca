import { globalInvoiceHeader } from './invoicing';
import { splitIva } from './money';

/**
 * Mientras el timbrado sea simulado (src/data/invoiceService.ts), el PDF se marca «SIN VALOR FISCAL».
 * Cuando el sistema actual/PAC devuelva UUID, sellos y XML reales, se pasan en el documento y esto pasa a false.
 */
export const PAC_SIMULATED = true;

const USES: Record<string, string> = {
  G01: 'Adquisición de mercancías', G03: 'Gastos en general', S01: 'Sin efectos fiscales', P01: 'Por definir', CP01: 'Pagos'
};
const FORMS: Record<string, string> = {
  '01': 'Efectivo', '02': 'Cheque nominativo', '03': 'Transferencia electrónica de fondos', '04': 'Tarjeta de crédito',
  '28': 'Tarjeta de débito', '99': 'Por definir'
};
const METHODS: Record<string, string> = { PUE: 'Pago en una sola exhibición', PPD: 'Pago en parcialidades o diferido' };
const REGIMES: Record<string, string> = {
  '601': 'General de Ley Personas Morales', '603': 'Personas Morales con Fines no Lucrativos', '612': 'Personas Físicas con Actividades Empresariales y Profesionales',
  '616': 'Sin obligaciones fiscales', '621': 'Incorporación Fiscal', '626': 'Régimen Simplificado de Confianza'
};
const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

/** «03» o «03 Transferencia» → «03 Transferencia electrónica de fondos»; si no se conoce, el valor tal cual. */
const label = (dict: Record<string, string>, raw?: string) => {
  const code = (raw ?? '').trim().split(/\s+/)[0]?.toUpperCase() ?? '';
  return code ? (dict[code] ? `${code} ${dict[code]}` : code) : '—';
};

/* ------------------------------- importe en letra ------------------------------ */

const UNITS = ['', 'UN', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE', 'DIEZ', 'ONCE', 'DOCE', 'TRECE', 'CATORCE', 'QUINCE',
  'DIECISÉIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE', 'VEINTE', 'VEINTIÚN', 'VEINTIDÓS', 'VEINTITRÉS', 'VEINTICUATRO', 'VEINTICINCO', 'VEINTISÉIS', 'VEINTISIETE', 'VEINTIOCHO', 'VEINTINUEVE'];
const TENS = ['', '', '', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'];
const HUNDREDS = ['', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS'];

function below1000(n: number): string {
  if (n === 100) return 'CIEN';
  const h = Math.floor(n / 100), r = n % 100;
  const parts: string[] = [];
  if (h) parts.push(HUNDREDS[h]);
  if (r) {
    if (r < 30) parts.push(UNITS[r]);
    else parts.push(TENS[Math.floor(r / 10)] + (r % 10 ? ' Y ' + UNITS[r % 10] : ''));
  }
  return parts.join(' ');
}

function integerWords(n: number): string {
  if (n === 0) return 'CERO';
  const millions = Math.floor(n / 1_000_000), thousands = Math.floor((n % 1_000_000) / 1000), rest = n % 1000;
  const parts: string[] = [];
  if (millions) parts.push(millions === 1 ? 'UN MILLÓN' : below1000(millions).replace(/UN$/, 'UN') + ' MILLONES');
  if (thousands) parts.push(thousands === 1 ? 'MIL' : below1000(thousands) + ' MIL');
  if (rest) parts.push(below1000(rest));
  return parts.join(' ');
}

/** 1092347 centavos → «DIEZ MIL NOVECIENTOS VEINTITRÉS PESOS CON 47/100 M.N.» */
export function amountInWords(cents: number): string {
  const total = Math.max(0, Math.round(cents));
  const pesos = Math.floor(total / 100), cts = total % 100;
  const words = integerWords(pesos);
  const unit = pesos === 1 ? 'PESO' : (pesos !== 0 && pesos % 1_000_000 === 0) ? 'DE PESOS' : 'PESOS';
  return `${words} ${unit} CON ${String(cts).padStart(2, '0')}/100 M.N.`;
}

/* --------------------------------- modelo imprimible ---------------------------- */

export interface CfdiConcept {
  /** Código/SKU del producto (NoIdentificacion). */
  code?: string;
  key: string; unitKey: string; unitName: string; qty: number; description: string;
  /** Importes en centavos, sin IVA. */
  unitValue: number; amount: number; discount: number;
}

export interface CfdiModel {
  kind: 'individual' | 'global' | 'credit_note' | 'payment';
  /** I = ingreso, E = egreso, P = pago (complemento de pago). */
  type: 'I' | 'E' | 'P';
  typeLabel: string;
  serie: string; folio: string; date: string; uuid: string; simulated: boolean; cancelled: boolean;
  issuer: { name: string; rfc: string; regime: string; zip: string; branch: string; logo?: string };
  receiver: { name: string; rfc: string; use: string; regime: string; zip: string; email?: string; code?: string };
  /** Condiciones de pago (p. ej. «Contado»); vacío si no aplica. */
  conditions: string;
  /** Datos del timbrado real (PAC). Mientras sea simulado quedan vacíos y el PDF imprime «—». */
  stamp?: { certifiedAt?: string; csdIssuer?: string; csdSat?: string; selloEmisor?: string; selloSat?: string; cadenaOriginal?: string };
  payMethod: string; payForm: string;
  concepts: CfdiConcept[];
  subtotal: number; discount: number; iva: number; total: number; totalWords: string;
  global?: { periodicity: string; months: string; year: string; day: string };
  related?: { relation: string; uuid: string };
  /** Complemento de pago (tipo P): el abono y la factura PPD que liquida parcialmente (importes en centavos con IVA incluido). */
  payment?: { date: string; formCode: string; form: string; amount: number; docto: { uuid: string; serie: string; folio: string; installment: number; prevBalance: number; paid: number; newBalance: number } };
}

export interface BuildInput {
  doc: { id: string; kind: CfdiModel['kind']; saleIds: string[]; installment?: number; uuid: string; total: number; createdAt: string; rfc: string; name?: string; cfdiUse?: string;
    payMethod?: string; payForm?: string; email?: string; day?: string; cancelled?: boolean; relatedTo?: string };
  company: { legal: string; rfc: string; invoiceSerie: string; regime?: string; zip?: string; logo?: string };
  branchName: string;
  /** Ventas del documento; para la nota de crédito, las de la factura que cancela. */
  sales: Array<{ id: string; lines: Array<{ productId: string; sku?: string; name: string; qty: number; price: number; returned: number; discount?: number }>; total: number }>;
  /** Importe neto de cada venta tras devoluciones. */
  netTotal(sale: BuildInput['sales'][number]): number;
  sat?: Map<string, { key?: string; unit?: string }>;
  customer?: { id?: string; zip?: string; cfdi?: { regime: string } };
  stamp?: CfdiModel['stamp'];
  /** Complemento de pago: abono y factura PPD relacionada. */
  paymentOf?: { createdAt: string; method: string; amount: number; balanceBefore: number; balanceAfter: number; invoice: { id: string; uuid: string; payMethod?: string } };
  /** Documento que se cancela (solo nota de crédito). */
  origin?: { id: string; uuid: string; kind: CfdiModel['kind']; name?: string; rfc: string; cfdiUse?: string; payMethod?: string; payForm?: string; day?: string };
}

const DEFAULT_KEY = '01010101';
const UNIT_NAMES: Record<string, string> = { H87: 'Pieza', ACT: 'Actividad', E48: 'Unidad de servicio', KGM: 'Kilogramo', MTR: 'Metro' };

function productConcepts(input: BuildInput): CfdiConcept[] {
  const out: CfdiConcept[] = [];
  for (const sale of input.sales) {
    for (const l of sale.lines) {
      const qty = l.qty - l.returned;
      if (qty <= 0) continue;
      const discount = Math.round((l.discount ?? 0) * (qty / l.qty));
      const gross = qty * l.price - discount; // con IVA incluido
      const base = splitIva(gross).subtotal;
      const sat = input.sat?.get(l.productId);
      const unitKey = (sat?.unit || 'H87').toUpperCase();
      out.push({
        code: l.sku || l.productId, key: sat?.key || DEFAULT_KEY, unitKey, unitName: UNIT_NAMES[unitKey] ?? unitKey, qty, description: l.name,
        unitValue: Math.round((base + splitIva(discount).subtotal) / qty), amount: base + splitIva(discount).subtotal, discount: splitIva(discount).subtotal
      });
    }
  }
  return out;
}

/** Cada ticket como concepto con su folio (AGENTS.md §13.2). */
function globalConcepts(input: BuildInput): CfdiConcept[] {
  return input.sales.map((s) => {
    const base = splitIva(input.netTotal(s)).subtotal;
    return { code: s.id, key: DEFAULT_KEY, unitKey: 'ACT', unitName: UNIT_NAMES.ACT, qty: 1, description: `Venta ${s.id}`, unitValue: base, amount: base, discount: 0 };
  });
}

/** Ajusta el último concepto para que subtotal = suma de conceptos − descuento cuadre con el total con IVA (redondeo por línea, §7.5). */
function reconcile(concepts: CfdiConcept[], subtotal: number): void {
  if (!concepts.length) return;
  const sum = concepts.reduce((s, c) => s + c.amount - c.discount, 0);
  const diff = subtotal - sum;
  if (!diff) return;
  const last = concepts[concepts.length - 1];
  last.amount += diff;
  last.unitValue = Math.round(last.amount / last.qty);
}

const PAY_FORM_CODE: Record<string, string> = { cash: '01', card: '04', transfer: '03', mixed: '99' };

/** Complemento de pago: CFDI tipo P por un abono, con total 0 y el pago ligado a la factura PPD (AGENTS.md §10.4). */
function buildPaymentModel(input: BuildInput): CfdiModel {
  const { doc, company, paymentOf: p } = input;
  if (!p) throw new Error('El complemento de pago requiere el abono y su factura.');
  const formCode = PAY_FORM_CODE[p.method] ?? '99';
  return {
    kind: 'payment', type: 'P', typeLabel: 'P – Pago', serie: company.invoiceSerie, folio: doc.id, date: doc.createdAt, uuid: doc.uuid,
    simulated: PAC_SIMULATED, cancelled: !!doc.cancelled,
    issuer: { name: company.legal, rfc: company.rfc, regime: label(REGIMES, company.regime), zip: company.zip ?? '—', branch: input.branchName, logo: company.logo },
    receiver: { name: doc.name ?? doc.rfc, rfc: doc.rfc, use: label(USES, 'CP01'), regime: label(REGIMES, input.customer?.cfdi?.regime), zip: input.customer?.zip ?? '—', email: doc.email, code: input.customer?.id },
    payMethod: '—', payForm: '—', conditions: '', stamp: input.stamp,
    concepts: [{ key: '84111506', unitKey: 'ACT', unitName: UNIT_NAMES.ACT, qty: 1, description: 'Pago', unitValue: 0, amount: 0, discount: 0 }],
    subtotal: 0, discount: 0, iva: 0, total: 0, totalWords: amountInWords(0),
    payment: {
      date: p.createdAt, formCode, form: label(FORMS, formCode), amount: p.amount,
      docto: { uuid: p.invoice.uuid, serie: company.invoiceSerie, folio: p.invoice.id, installment: doc.installment ?? 1, prevBalance: p.balanceBefore, paid: p.amount, newBalance: p.balanceAfter }
    }
  };
}

export function buildCfdiModel(input: BuildInput): CfdiModel {
  const { doc, company } = input;
  if (doc.kind === 'payment') return buildPaymentModel(input);
  const isNote = doc.kind === 'credit_note';
  // La nota de crédito replica los conceptos y el receptor del comprobante que cancela.
  const src = isNote && input.origin ? input.origin : doc;
  const isGlobal = src.kind === 'global';
  const header = globalInvoiceHeader();
  const concepts = isGlobal ? globalConcepts(input) : productConcepts(input);
  const { subtotal, iva } = splitIva(doc.total);
  reconcile(concepts, subtotal);
  const discount = concepts.reduce((s, c) => s + c.discount, 0);
  const [y, m] = (src.day ?? doc.createdAt).slice(0, 10).split('-');
  return {
    kind: doc.kind, type: isNote ? 'E' : 'I', typeLabel: isNote ? 'E – Egreso (nota de crédito)' : 'I – Ingreso',
    serie: company.invoiceSerie, folio: doc.id, date: doc.createdAt, uuid: doc.uuid, simulated: PAC_SIMULATED, cancelled: !!doc.cancelled,
    issuer: { name: company.legal, rfc: company.rfc, regime: label(REGIMES, company.regime), zip: company.zip ?? '—', branch: input.branchName, logo: company.logo },
    receiver: isGlobal
      ? { name: header.name, rfc: header.rfc, use: label(USES, header.cfdiUse), regime: label(REGIMES, header.regime), zip: company.zip ?? '—' }
      : { name: src.name ?? src.rfc, rfc: src.rfc, use: label(USES, src.cfdiUse ?? (isNote ? 'G02' : undefined)), regime: label(REGIMES, input.customer?.cfdi?.regime), zip: input.customer?.zip ?? '—', email: doc.email, code: input.customer?.id },
    payMethod: isGlobal ? label(METHODS, 'PUE') : label(METHODS, src.payMethod ?? (isNote ? 'PUE' : undefined)),
    payForm: isGlobal ? label(FORMS, '99') : label(FORMS, src.payForm ?? (isNote ? '99' : undefined)),
    conditions: isGlobal || (src.payMethod ?? 'PUE') === 'PUE' ? 'Contado' : '', stamp: input.stamp,
    concepts, subtotal: subtotal + discount, discount, iva, total: doc.total, totalWords: amountInWords(doc.total),
    global: isGlobal ? { periodicity: '01 Diario', months: MONTHS[Number(m) - 1] ?? m, year: y, day: (src.day ?? '').slice(0, 10) } : undefined,
    related: isNote && input.origin ? { relation: '01 Nota de crédito de los documentos relacionados', uuid: input.origin.uuid } : undefined
  };
}
