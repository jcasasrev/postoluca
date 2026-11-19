import type { CfdiModel } from './cfdiPdf';

const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const money = (cents: number) => (cents / 100).toFixed(2);
/** «G03 Gastos en general» → «G03»; «—» → ''. */
const code = (label: string) => { const c = (label ?? '').trim().split(/\s+/)[0] ?? ''; return c === '—' ? '' : c; };
const attrs = (o: Record<string, string | undefined>) =>
  Object.entries(o).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `${k}="${esc(String(v))}"`).join(' ');

const MONTH_NUM: Record<string, string> = {
  Enero: '01', Febrero: '02', Marzo: '03', Abril: '04', Mayo: '05', Junio: '06', Julio: '07', Agosto: '08', Septiembre: '09', Octubre: '10', Noviembre: '11', Diciembre: '12'
};

/** Fecha sin zona, como la exige el SAT (hora local de expedición). */
const stamp = (iso: string) => {
  const d = new Date(iso), p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};

/** Complemento de pago 2.0: totales y un pago con su documento relacionado (importes con IVA incluido, IVA 16 %). */
function paymentComplement(p: NonNullable<CfdiModel['payment']>): string[] {
  const base = Math.round(p.amount / 1.16), iva = p.amount - base;
  return [
    '    <pago20:Pagos xmlns:pago20="http://www.sat.gob.mx/Pagos20" Version="2.0">',
    `      <pago20:Totales ${attrs({ TotalTrasladosBaseIVA16: money(base), TotalTrasladosImpuestoIVA16: money(iva), MontoTotalPagos: money(p.amount) })}/>`,
    `      <pago20:Pago ${attrs({ FechaPago: stamp(p.date), FormaDePagoP: p.formCode, MonedaP: 'MXN', TipoCambioP: '1', Monto: money(p.amount) })}>`,
    `        <pago20:DoctoRelacionado ${attrs({ IdDocumento: p.docto.uuid, Serie: p.docto.serie, Folio: p.docto.folio.startsWith(p.docto.serie + '-') ? p.docto.folio.slice(p.docto.serie.length + 1) : p.docto.folio, MonedaDR: 'MXN', EquivalenciaDR: '1', NumParcialidad: String(p.docto.installment), ImpSaldoAnt: money(p.docto.prevBalance), ImpPagado: money(p.docto.paid), ImpSaldoInsoluto: money(p.docto.newBalance), ObjetoImpDR: '02' })}>`,
    '          <pago20:ImpuestosDR><pago20:TrasladosDR>',
    `            <pago20:TrasladoDR ${attrs({ BaseDR: money(base), ImpuestoDR: '002', TipoFactorDR: 'Tasa', TasaOCuotaDR: '0.160000', ImporteDR: money(iva) })}/>`,
    '          </pago20:TrasladosDR></pago20:ImpuestosDR>',
    '        </pago20:DoctoRelacionado>',
    '      </pago20:Pago>',
    '    </pago20:Pagos>'
  ];
}

/**
 * XML del CFDI 4.0 (ingreso o egreso) a partir del mismo modelo que el PDF.
 * Mientras el timbrado sea simulado no lleva sello, certificado ni TimbreFiscalDigital: es una estructura válida para revisión, SIN valor fiscal.
 */
export function buildCfdiXml(m: CfdiModel): string {
  const base = (c: CfdiModel['concepts'][number]) => c.amount - c.discount;
  // IVA por concepto con redondeo por línea; el último concepto absorbe la diferencia para cuadrar con el total (§7.5).
  const ivas = m.concepts.map((c) => Math.round(base(c) * 0.16));
  if (ivas.length) ivas[ivas.length - 1] += m.iva - ivas.reduce((s, v) => s + v, 0);
  const rate = '0.160000';
  const isPay = m.kind === 'payment';
  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    ...(m.simulated ? ['<!-- TIMBRADO SIMULADO: este XML no está sellado ni timbrado y NO tiene valor fiscal. -->'] : []),
    `<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.sat.gob.mx/cfd/4 http://www.sat.gob.mx/sitio_internet/cfd/4/cfdv40.xsd" ${attrs({
      Version: '4.0', Serie: m.serie, Folio: m.folio.startsWith(m.serie + '-') ? m.folio.slice(m.serie.length + 1) : m.folio, Fecha: stamp(m.date),
      FormaPago: code(m.payForm), MetodoPago: code(m.payMethod), SubTotal: money(m.subtotal), Descuento: m.discount ? money(m.discount) : undefined,
      Moneda: m.kind === 'payment' ? 'XXX' : 'MXN', Total: money(m.total), TipoDeComprobante: m.type, Exportacion: '01', LugarExpedicion: m.issuer.zip === '—' ? '' : m.issuer.zip
    })}>`
  ];
  if (m.global) lines.push(`  <cfdi:InformacionGlobal ${attrs({ Periodicidad: code(m.global.periodicity), Meses: MONTH_NUM[m.global.months] ?? '', 'Año': m.global.year })}/>`);
  if (m.related) lines.push(`  <cfdi:CfdiRelacionados TipoRelacion="${esc(code(m.related.relation))}">`, `    <cfdi:CfdiRelacionado UUID="${esc(m.related.uuid)}"/>`, '  </cfdi:CfdiRelacionados>');
  lines.push(
    `  <cfdi:Emisor ${attrs({ Rfc: m.issuer.rfc, Nombre: m.issuer.name, RegimenFiscal: code(m.issuer.regime) })}/>`,
    `  <cfdi:Receptor ${attrs({ Rfc: m.receiver.rfc, Nombre: m.receiver.name, DomicilioFiscalReceptor: m.receiver.zip === '—' ? '' : m.receiver.zip, RegimenFiscalReceptor: code(m.receiver.regime), UsoCFDI: code(m.receiver.use) })}/>`,
    '  <cfdi:Conceptos>'
  );
  m.concepts.forEach((c, i) => {
    lines.push(
      `    <cfdi:Concepto ${attrs({ ClaveProdServ: c.key, NoIdentificacion: c.code, Cantidad: String(c.qty), ClaveUnidad: c.unitKey, Unidad: c.unitName, Descripcion: c.description, ValorUnitario: (c.unitValue / 100).toFixed(6), Importe: money(c.amount), Descuento: c.discount ? money(c.discount) : undefined, ObjetoImp: isPay ? '01' : '02' })}${isPay ? '/' : ''}>`,
      ...(isPay ? [] : [
        '      <cfdi:Impuestos>', '        <cfdi:Traslados>',
        `          <cfdi:Traslado ${attrs({ Base: money(base(c)), Impuesto: '002', TipoFactor: 'Tasa', TasaOCuota: rate, Importe: money(ivas[i]) })}/>`,
        '        </cfdi:Traslados>', '      </cfdi:Impuestos>', '    </cfdi:Concepto>'
      ])
    );
  });
  lines.push('  </cfdi:Conceptos>');
  if (!isPay) lines.push(
    `  <cfdi:Impuestos TotalImpuestosTrasladados="${money(m.iva)}">`, '    <cfdi:Traslados>',
    `      <cfdi:Traslado ${attrs({ Base: money(m.subtotal - m.discount), Impuesto: '002', TipoFactor: 'Tasa', TasaOCuota: rate, Importe: money(m.iva) })}/>`,
    '    </cfdi:Traslados>', '  </cfdi:Impuestos>'
  );
  const pay = m.payment ? paymentComplement(m.payment) : [];
  if (pay.length || !m.simulated) {
    lines.push('  <cfdi:Complemento>', ...pay);
    if (!m.simulated) lines.push(`    <tfd:TimbreFiscalDigital xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigital" Version="1.1" UUID="${esc(m.uuid)}" FechaTimbrado="${stamp(m.date)}"/>`);
    lines.push('  </cfdi:Complemento>');
  }
  lines.push('</cfdi:Comprobante>', '');
  return lines.join('\n');
}

export const cfdiXmlFileName = (m: CfdiModel) => `CFDI-${m.folio}-${m.uuid.replace(/[^A-Za-z0-9]/g, '').slice(0, 8)}.xml`;
