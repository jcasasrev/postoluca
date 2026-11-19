import { describe, expect, it } from 'vitest';
import { buildCfdiModel } from './cfdiPdf';
import { buildCfdiXml, cfdiXmlFileName } from './cfdiXml';

const company = { legal: 'Bicicletas & Cía, S.A.', rfc: 'BDC850214KJ3', invoiceSerie: 'A', regime: '601', zip: '81200' };
const s = { id: 'T-1', lines: [{ productId: 'a', name: 'Cadena "HG54"', qty: 2, price: 11600, returned: 0, discount: 1160 }, { productId: 'b', name: 'Cámara', qty: 1, price: 5800, returned: 0 }], total: 2 * 11600 - 1160 + 5800 };
const model = (kind: 'individual' | 'global' = 'individual') => buildCfdiModel({
  doc: { id: 'A-000484', kind, saleIds: ['T-1'], uuid: 'AAAA-BBBB-CCCC', total: s.total, createdAt: '2026-11-05T12:00:00', rfc: kind === 'global' ? 'XAXX010101000' : 'BADA450426EK4', name: 'ADRIAN', cfdiUse: 'G03', payMethod: 'PUE', payForm: '01', day: '2026-11-05' },
  company, branchName: 'Centro', sales: [s], netTotal: (x) => x.total, customer: { zip: '81000', cfdi: { regime: '612' } }
});

describe('buildCfdiXml', () => {
  it('genera el Comprobante 4.0 con emisor, receptor, conceptos e impuestos que cuadran', () => {
    const x = buildCfdiXml(model());
    expect(x).toContain('<cfdi:Comprobante');
    expect(x).toContain('Version="4.0"');
    expect(x).toContain('Serie="A" Folio="000484"');
    expect(x).toContain('TipoDeComprobante="I"');
    expect(x).toContain('Rfc="BDC850214KJ3" Nombre="Bicicletas &amp; Cía, S.A." RegimenFiscal="601"');
    expect(x).toContain('UsoCFDI="G03"');
    expect(x).toContain('Descripcion="Cadena &quot;HG54&quot;"');
    expect(x).toContain('FormaPago="01"');
    expect(x).toContain('MetodoPago="PUE"');
    expect(x).toContain('TasaOCuota="0.160000"');
    // El IVA de los conceptos suma el IVA total del comprobante.
    const total = (x.match(/<cfdi:Impuestos TotalImpuestosTrasladados="([\d.]+)"/) ?? [])[1];
    const ivas = [...x.matchAll(/<cfdi:Traslado Base="[\d.]+" Impuesto="002" TipoFactor="Tasa" TasaOCuota="0.160000" Importe="([\d.]+)"/g)].map((r) => Number(r[1]));
    const conceptIvas = ivas.slice(0, -1).reduce((a, b) => a + b, 0);
    expect(conceptIvas.toFixed(2)).toBe(total);
  });
  it('simulado: sin timbre ni sellos y con aviso', () => {
    const x = buildCfdiXml(model());
    expect(x).toContain('TIMBRADO SIMULADO');
    expect(x).not.toContain('TimbreFiscalDigital');
    expect(x).not.toContain('Sello=');
  });
  it('global: información global y un concepto por ticket', () => {
    const x = buildCfdiXml(model('global'));
    expect(x).toContain('<cfdi:InformacionGlobal Periodicidad="01" Meses="11" Año="2026"/>');
    expect(x).toContain('Descripcion="Venta T-1"');
    expect(x).toContain('Rfc="XAXX010101000"');
  });
  it('nombre de archivo con folio y UUID', () => {
    expect(cfdiXmlFileName(model())).toBe('CFDI-A-000484-AAAABBBB.xml');
  });
});
