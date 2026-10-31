import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cancelInvoice, eligibleTickets, invoiceIndividual, issueGlobal } from './invoiceService';
import { repos } from './repositories';
import { seedIfEmpty } from './seed';
import { useConnection } from '../stores/connection';

const day = new Date().toLocaleDateString('sv-SE');
const base = { companyId: 'bdc', branch: 'principal' as const };
const fiscal = { rfc: 'RUFM900512Q3', name: 'María Fernanda Ruiz', cfdiUse: 'G03', email: 'maria@correo.mx' };

beforeAll(async () => {
  await seedIfEmpty();
});
beforeEach(() => useConnection.getState().setOnline(true));

describe('invoiceIndividual', () => {
  it('sin conexión no se timbra', async () => {
    useConnection.getState().setOnline(false);
    expect(await invoiceIndividual({ ...base, saleId: 'T-001281', ...fiscal })).toMatchObject({ ok: false, reason: 'offline' });
    expect((await repos.sale.byId('bdc', 'T-001281'))!.status).toBe('Pendiente');
  });

  it('exige RFC válido, uso de CFDI y correo', async () => {
    expect(await invoiceIndividual({ ...base, saleId: 'T-001281', ...fiscal, rfc: 'XX' })).toMatchObject({ ok: false, reason: 'invalid_rfc' });
    expect(await invoiceIndividual({ ...base, saleId: 'T-001281', ...fiscal, cfdiUse: '' })).toMatchObject({ ok: false, reason: 'cfdi_use_required' });
    expect(await invoiceIndividual({ ...base, saleId: 'T-001281', ...fiscal, email: 'sin-arroba' })).toMatchObject({ ok: false, reason: 'email_required' });
  });

  it('timbra un ticket pendiente con la siguiente serie y folio', async () => {
    const r = await invoiceIndividual({ ...base, saleId: 'T-001281', ...fiscal });
    expect(r.ok && r.doc).toMatchObject({ id: 'A-000482', kind: 'individual', saleIds: ['T-001281'], total: 154700, rfc: 'RUFM900512Q3' });
    expect(r.ok && r.doc.uuid).toMatch(/^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
    expect((await repos.sale.byId('bdc', 'T-001281'))!.status).toBe('Facturado');
  });

  it('no factura tickets ya facturados, cancelados o incluidos en la global', async () => {
    for (const id of ['T-001283', 'T-001277', 'T-001282', 'T-001281']) {
      expect(await invoiceIndividual({ ...base, saleId: id, ...fiscal })).toMatchObject({ ok: false, reason: 'not_invoiceable' });
    }
  });
});

describe('factura global', () => {
  it('solo incluye tickets de público en general no facturados ni cancelados', async () => {
    const ids = (await eligibleTickets('bdc', 'principal', day)).map((s) => s.id);
    expect(ids.sort()).toEqual(['T-001278', 'T-001280', 'T-001282']);
  });

  it('sin conexión o sin autorización no se emite', async () => {
    expect(await issueGlobal({ ...base, day, authorizedBy: '' })).toMatchObject({ ok: false, reason: 'authorization_required' });
    useConnection.getState().setOnline(false);
    expect(await issueGlobal({ ...base, day, authorizedBy: 'Admin' })).toMatchObject({ ok: false, reason: 'offline' });
  });

  it('no emite si no hay tickets elegibles', async () => {
    expect(await issueGlobal({ companyId: 'bdc', branch: 'alterno', day, authorizedBy: 'Admin' })).toMatchObject({ ok: false, reason: 'nothing_to_invoice' });
  });

  it('emite una global con receptor genérico y no permite una segunda el mismo día y sucursal', async () => {
    const r = await issueGlobal({ ...base, day, authorizedBy: 'Admin' });
    expect(r.ok && r.doc).toMatchObject({ kind: 'global', rfc: 'XAXX010101000', total: 136800 });
    expect(r.ok && r.doc.saleIds.sort()).toEqual(['T-001278', 'T-001280', 'T-001282']);
    expect(r.ok && r.header).toMatchObject({ name: 'PUBLICO EN GENERAL', cfdiUse: 'S01', regime: '616', periodicity: '01' });
    expect(await issueGlobal({ ...base, day, authorizedBy: 'Admin' })).toMatchObject({ ok: false, reason: 'already_issued' });
  });
});

describe('cancelInvoice', () => {
  it('exige autorización y conexión', async () => {
    expect(await cancelInvoice({ companyId: 'bdc', invoiceId: 'A-000482', authorizedBy: '' })).toMatchObject({ ok: false, reason: 'authorization_required' });
    useConnection.getState().setOnline(false);
    expect(await cancelInvoice({ companyId: 'bdc', invoiceId: 'A-000482', authorizedBy: 'Admin' })).toMatchObject({ ok: false, reason: 'offline' });
  });

  it('cancela con nota de crédito y libera el ticket', async () => {
    const r = await cancelInvoice({ companyId: 'bdc', invoiceId: 'A-000482', authorizedBy: 'Admin' });
    expect(r.ok && r.creditNote).toMatchObject({ kind: 'credit_note', relatedTo: 'A-000482', total: 154700 });
    expect((await repos.invoice.byId('bdc', 'A-000482'))!.cancelled).toBe(true);
    expect((await repos.sale.byId('bdc', 'T-001281'))!.status).toBe('Pendiente');
  });

  it('no se cancela dos veces la misma factura', async () => {
    expect(await cancelInvoice({ companyId: 'bdc', invoiceId: 'A-000482', authorizedBy: 'Admin' })).toMatchObject({ ok: false, reason: 'already_cancelled' });
  });
});
