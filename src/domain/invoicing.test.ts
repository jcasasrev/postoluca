import { describe, expect, it } from 'vitest';
import { eligibleForGlobal, globalInvoiceHeader, type InvoiceTicket } from './invoicing';

const t = (id: string, status: InvoiceTicket['status']): InvoiceTicket => ({ id, status, total: 1000 });

describe('invoicing', () => {
  it('la global excluye cancelados y facturados individualmente', () => {
    const r = eligibleForGlobal([t('1', 'Global'), t('2', 'Cancelado'), t('3', 'Facturado'), t('4', 'Pendiente')]);
    expect(r.map((x) => x.id)).toEqual(['1', '4']);
  });
  it('encabezado de global usa datos de público en general', () => {
    expect(globalInvoiceHeader()).toEqual({ rfc: 'XAXX010101000', name: 'PUBLICO EN GENERAL', cfdiUse: 'S01', regime: '616', periodicity: '01' });
  });
});
