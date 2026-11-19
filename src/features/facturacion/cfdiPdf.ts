import type { CfdiConcept, CfdiModel } from '../../domain/cfdiPdf';

/**
 * Representación impresa del CFDI 4.0 en tamaño carta, con el formato de las facturas de la empresa
 * (referencia: fact_35566_fdg_20261028.pdf): encabezado con logo, bloques CLIENTE / FACTURA, tabla de conceptos
 * y pie con QR, totales y sellos que se repite en cada hoja ("Hoja n De N"). Las medidas están en puntos.
 */

type RGB = [number, number, number];
const TAN: RGB = [243, 213, 141];
const INK: RGB = [60, 53, 35];
const SEP: RGB = [198, 198, 198];
const RED: RGB = [220, 0, 0];

const nf = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = (cents: number) => nf.format(cents / 100);

const UNIT_SHORT: Record<string, string> = { H87: 'PZ', ACT: 'ACT', E48: 'SERV', KGM: 'KG', MTR: 'M', XKI: 'KIT', SET: 'JG', LTR: 'LT' };

// Zona de conceptos: primera línea a 273.1 pt y 9.7 pt por renglón, hasta el separador del pie.
const ROW_TOP = 273.1, LINE = 9.7, ROW_MAX = 548;
// La fuente del formato original es más angosta que Helvetica: se compensa con 6.6 pt y más ancho para no envolver de más.
const DESC_X = 164, DESC_W = 190, DESC_SIZE = 6.6;

/** URL de verificación del SAT. */
export function verificationUrl(m: CfdiModel): string {
  const total = (m.total / 100).toFixed(6).padStart(17, '0');
  return `https://verificacfdi.facturaelectronica.sat.gob.mx/default.aspx?id=${encodeURIComponent(m.uuid)}&re=${m.issuer.rfc}&rr=${m.receiver.rfc}&tt=${total}&fe=${(m.stamp?.selloEmisor ?? '').slice(-8)}`;
}

export const cfdiFileName = (m: CfdiModel) => `CFDI-${m.folio}-${m.uuid.replace(/[^A-Za-z0-9]/g, '').slice(0, 8)}.pdf`;

/** Interop ESM/CJS: según el empaquetador la función viene con nombre, en `default` o en `default.default`. */
function pick<T>(mod: unknown, name: string): T {
  let cur = mod as Record<string, unknown> | undefined;
  for (let i = 0; i < 3 && cur; i++) {
    if (typeof cur[name] === 'function') return cur[name] as T;
    if (typeof cur === 'function') return cur as T;
    cur = cur.default as Record<string, unknown> | undefined;
  }
  throw new Error(`No se pudo cargar ${name}`);
}

/** Logo como data URL (acepta data URL o una URL de imagen); null si no hay o no se pudo leer. */
async function loadLogo(src?: string): Promise<string | null> {
  if (!src) return null;
  if (src.startsWith('data:')) return src;
  try {
    const blob = await (await fetch(src)).blob();
    return await new Promise<string>((ok, fail) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = fail; r.readAsDataURL(blob); });
  } catch { return null; }
}

const stamp = (iso: string) => {
  const d = new Date(iso), p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};

const chunk = (s: string, n: number) => (s.match(new RegExp(`.{1,${n}}`, 'g')) ?? []);

export async function renderCfdiPdf(m: CfdiModel): Promise<Blob> {
  const [{ jsPDF }, qrMod, logoData] = await Promise.all([import('jspdf'), import('qrcode'), loadLogo(m.issuer.logo)]);
  const toDataURL = pick<typeof qrMod.toDataURL>(qrMod, 'toDataURL');
  const doc = new jsPDF({ unit: 'pt', format: 'letter', compress: true });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  const qr = await toDataURL(verificationUrl(m), { margin: 0, width: 260 });

  const title = m.kind === 'payment' ? 'COMPLEMENTO DE PAGO' : m.kind === 'credit_note' ? 'NOTA DE CRÉDITO' : m.kind === 'global' ? 'FACTURA GLOBAL' : 'FACTURA';
  const folioNum = m.serie && m.folio.startsWith(m.serie + '-') ? m.folio.slice(m.serie.length + 1) : m.folio;
  const dash = (v?: string) => (v && v.trim() ? v : '—');

  const font = (style: 'normal' | 'bold', size: number, family: 'helvetica' | 'courier' = 'helvetica') => { doc.setFont(family, style); doc.setFontSize(size); };
  const txt = (s: string, x: number, y: number, o?: { align?: 'left' | 'right' | 'center'; maxWidth?: number }) => doc.text(s, x, y, o);
  const box = (x: number, y: number, w: number, h: number, r: number, fill: RGB = TAN) => {
    doc.setFillColor(...fill); doc.setDrawColor(...INK); doc.setLineWidth(0.8); doc.roundedRect(x, y, w, h, r, r, 'FD');
  };

  // --- Distribución de conceptos por hoja ---
  font('normal', DESC_SIZE);
  type Row = { c: CfdiConcept; lines: string[] };
  const rows: Row[] = m.concepts.map((c) => ({ c, lines: doc.splitTextToSize(c.description, DESC_W) as string[] }));
  const pages: Row[][] = [];
  let cur: Row[] = [], y = ROW_TOP;
  for (const r of rows) {
    if (cur.length && y + (r.lines.length - 1) * LINE > ROW_MAX) { pages.push(cur); cur = []; y = ROW_TOP; }
    cur.push(r); y += r.lines.length * LINE;
  }
  pages.push(cur);
  // Cadena original del complemento: en la última hoja, o en una hoja nueva si ya no cabe.
  const cadena = m.stamp?.cadenaOriginal || (m.simulated ? 'SIMULADO: la cadena original se genera con el timbrado real del PAC.' : '');
  const cadLines = chunk(cadena, 135);
  const cadHeight = 16 + cadLines.length * 7;
  let cadY = y + 6;
  if (cadY + cadHeight > ROW_MAX + 4) { pages.push([]); cadY = ROW_TOP - 8; }
  const total = pages.length;

  pages.forEach((pageRows, idx) => {
    if (idx > 0) doc.addPage();
    const last = idx === total - 1;

    // Encabezado: logo (o razón social) y datos del emisor
    doc.setTextColor(0);
    if (logoData) {
      const p = doc.getImageProperties(logoData);
      const bw = 298, bh = 63, k = Math.min(bw / p.width, bh / p.height);
      doc.addImage(logoData, p.fileType, 35, 27, p.width * k, p.height * k);
    } else {
      font('bold', 13);
      (doc.splitTextToSize(m.issuer.name, 290) as string[]).forEach((l, i) => txt(l, 35, 46 + i * 15));
    }
    font('bold', 7);
    let iy = 39.1;
    // Sin logo, la razón social ya va grande a la izquierda: aquí no se repite.
    const issuerLines = [...(logoData ? (doc.splitTextToSize(m.issuer.name, 215) as string[]) : []), m.issuer.rfc, ...(m.issuer.regime === '—' ? [] : (doc.splitTextToSize(m.issuer.regime, 205) as string[]))];
    for (const l of issuerLines) { txt(l, 343.3, iy); iy += 11; }
    font('normal', 6.5);
    const extra: string[] = [];
    if (m.global) extra.push(`Información global: periodicidad ${m.global.periodicity}, ${m.global.months} ${m.global.year}`);
    if (m.payment) {
      const d = m.payment.docto, money = (c: number) => '$' + (c / 100).toFixed(2);
      extra.push(`Pago ${new Date(m.payment.date).toLocaleDateString('es-MX')} · forma ${m.payment.form} · monto ${money(m.payment.amount)}`,
        `Documento relacionado ${d.folio} (UUID ${d.uuid}) · parcialidad ${d.installment}`,
        `Saldo anterior ${money(d.prevBalance)} · pagado ${money(d.paid)} · saldo insoluto ${money(d.newBalance)}`);
    }
    if (m.related) extra.push(`CFDI relacionado (${m.related.relation.split(' ')[0]}): ${m.related.uuid}`);
    extra.forEach((l, i) => txt(l, 343.3, Math.max(iy + 3, 86) + i * 9, { maxWidth: 215 }));
    font('bold', 7);
    txt('Lugar de Expedición:', 37.3, 95.4);
    txt(`C.P. ${m.issuer.zip}`, 37.3, 106.7);

    // CLIENTE / FACTURA
    box(28, 127, 296, 17, 8.5); box(342, 127, 217, 17, 8.5);
    font('bold', 10); txt('CLIENTE', 176, 139.4, { align: 'center' }); txt(title, 450.5, 139.4, { align: 'center' });
    const L = (s: string, y2: number) => { font('bold', 7); txt(s, 86, y2, { align: 'right' }); };
    const V = (s: string, y2: number, w = 190) => { font('normal', 7); txt(s, 92.9, y2, { maxWidth: w }); };
    L('Nombre', 157.6); V(m.receiver.name, 157.6, 195);
    if (m.receiver.code) { font('normal', 7); txt(m.receiver.code, 294.6, 157.6); }
    L('Reg Fed Contr', 172.6); V(m.receiver.rfc, 172.6);
    L('Regimen Fiscal', 189.5); V(m.receiver.regime, 189.5);
    L('Uso CFDI', 207.8); V(m.receiver.use, 207.8);
    L('Domicilio Fiscal', 226.6); V(m.receiver.zip, 226.6);

    const F = (label: string, value: string, y2: number, vx: number) => {
      font('bold', 7); txt(label, 341.9, y2 + 1); font('normal', 6); txt(value, vx, y2);
    };
    F('Folio Fiscal', m.uuid, 158, 388.3);
    F('Fecha y Hora De Certificacion', dash(m.stamp?.certifiedAt), 170.9, 461);
    F('Fecha y Hora De Emisión', stamp(m.date), 182.9, 461);
    F('No. de serie del CSD del emisor', dash(m.stamp?.csdIssuer), 194.9, 461);
    F('No. de Serie del CSD del SAT', dash(m.stamp?.csdSat), 208.3, 461);
    F('Tipo Comprobante', m.type, 220.3, 461);
    font('bold', 7); txt('Serie', 341.9, 232.6); font('normal', 6); txt(m.serie || '—', 379.3, 232.3);
    font('bold', 6, 'courier'); txt('Folio', 440.9, 231.2); font('normal', 6); doc.setTextColor(...RED); txt(folioNum, 478.3, 232.3); doc.setTextColor(0);

    // Encabezado de la tabla
    box(28, 238.5, 527.5, 17, 8.5);
    font('bold', 8);
    txt('CODIGO / SAT', 50.9, 247.8); txt('DESCRIPCIÓN', 157.3, 247.8); txt('CANTIDAD', 336.6, 247.8);
    txt('UNI/SAT', 386.9, 247.8); txt('V. UNITARIO', 436.3, 247.8); txt('IMPORTE', 512.9, 247.8);

    // Conceptos
    let ry = ROW_TOP;
    for (const { c, lines } of pageRows) {
      font('normal', 7);
      font('normal', 6.5); txt(c.code ?? '', 28.3, ry); font('normal', 7); txt(c.key, 90, ry);
      font('normal', DESC_SIZE); lines.forEach((l, i) => txt(l, DESC_X, ry + i * LINE)); font('normal', 7);
      txt(c.qty.toFixed(3), 381, ry, { align: 'right' });
      txt(UNIT_SHORT[c.unitKey] ?? c.unitKey, 390.5, ry); txt(c.unitKey, 406.7, ry);
      txt(num(c.unitValue), 486, ry, { align: 'right' }); txt(num(c.amount), 556, ry, { align: 'right' });
      ry += lines.length * LINE;
    }
    if (last && cadena) {
      font('bold', 10); txt('Cadena Original del complemento de certificación del SAT', 40.3, cadY + 10);
      font('normal', 6, 'courier'); cadLines.forEach((l, i) => txt(l, 47, cadY + 20 + i * 7));
    }

    // Pie: se repite en cada hoja
    doc.setFillColor(...SEP); doc.rect(28, 555.5, 527.5, 3, 'F');
    font('bold', 7); txt('Este documento es una representación impresa de un CFDI Version', 164, 568); txt('4.0', 406.3, 568);
    doc.addImage(qr, 'PNG', 48, 570, 92, 92);
    const C = (label: string, value: string, y2: number) => { font('bold', 7); txt(label, 236, y2, { align: 'right' }); font('normal', 6, 'courier'); txt(value, 240.6, y2); };
    C('Condiciones de Pago:', m.conditions, 589.7); C('Forma de Pago:', m.payForm, 598.7); C('Metodo de Pago:', m.payMethod, 616.7);

    font('bold', 10); txt('Importe Con Letra', 40.3, 673.6);
    box(28, 676, 362, 19, 5);
    if (last) { font('normal', 7); txt(`*${m.totalWords}*`, 36, 688, { maxWidth: 346 }); }

    box(398, 584, 157, 112, 6); box(481, 584, 74, 112, 4, [255, 255, 255]);
    const T = (label: string, value: number | null, y2: number) => {
      font('bold', 8); txt(label, 440, y2, { align: 'center' });
      font('normal', 8); txt(value === null ? '-' : num(value), 551, y2, { align: 'right' });
    };
    T('Sub Total', last ? m.subtotal : null, 605.6); T('Descuento', last ? m.discount : null, 628.9);
    T('IVA(Retenido)', last ? 0 : null, 650.6); T('I.V.A. Tasa 0.16', last ? m.iva : null, 671.6); T('Total', last ? m.total : null, 690.5);

    font('bold', 10); txt('Sello Digital Emisor', 35.9, 706.6); txt('Sello Digital del SAT', 304.3, 706.6);
    box(28, 709.5, 257, 46, 6); box(294, 709.5, 261, 46, 6);
    const sello = (s: string | undefined, x: number) => {
      font('normal', 6, 'courier');
      const lines = s ? chunk(s, 68).slice(0, 6) : ['SIMULADO: sin sello digital (timbrado simulado).'];
      lines.forEach((l, i) => txt(l, x, 718.7 + i * 6));
    };
    sello(m.stamp?.selloEmisor, 32.9); sello(m.stamp?.selloSat, 299);

    font('normal', 6); txt('Hoja', 493.3, 788.4); txt(String(idx + 1), 516.2, 788.4); txt('De', 529.3, 788.4); txt(String(total), 543, 788.4);

    // Marca de agua mientras el timbrado sea simulado, o si el comprobante está cancelado
    if (m.simulated || m.cancelled) {
      doc.saveGraphicsState();
      doc.setGState(new (doc as unknown as { GState: new (o: { opacity: number }) => unknown }).GState({ opacity: 0.1 }) as never);
      doc.setTextColor(m.cancelled ? 200 : 255, m.cancelled ? 30 : 100, m.cancelled ? 30 : 0);
      font('bold', 46); txt(m.cancelled ? 'CANCELADO' : 'SIN VALOR FISCAL', W / 2, H / 2, { align: 'center' });
      if (m.simulated && !m.cancelled) { font('bold', 26); txt('TIMBRADO SIMULADO', W / 2, H / 2 + 40, { align: 'center' }); }
      doc.restoreGraphicsState(); doc.setTextColor(0);
    }
  });
  return doc.output('blob');
}

export async function downloadCfdiPdf(m: CfdiModel): Promise<void> {
  const url = URL.createObjectURL(await renderCfdiPdf(m));
  const a = document.createElement('a');
  a.href = url; a.download = cfdiFileName(m); a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Abre el PDF en una pestaña y lanza el diálogo de impresión. */
export async function printCfdiPdf(m: CfdiModel): Promise<boolean> {
  const url = URL.createObjectURL(await renderCfdiPdf(m));
  const w = window.open(url, '_blank');
  if (!w) { URL.revokeObjectURL(url); return false; }
  w.addEventListener('load', () => w.print());
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}
