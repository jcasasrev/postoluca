import { describe, expect, it } from 'vitest';
import { can } from './permissions';

describe('permissions', () => {
  it('el cajero no cancela ventas; el supervisor sí', () => {
    expect(can('cashier', 'cancel_sale')).toBe(false);
    expect(can('supervisor', 'cancel_sale')).toBe(true);
  });
  it('solo supervisor y admin reimprimen tickets', () => {
    expect(can('cashier', 'reprint_ticket')).toBe(false);
    expect(can('admin', 'reprint_ticket')).toBe(true);
  });
  it('solo admin consulta consolidado y cambia config fiscal', () => {
    expect(can('supervisor', 'consolidated_report')).toBe(false);
    expect(can('admin', 'fiscal_config')).toBe(true);
  });
  it('auditor no tiene permisos de escritura', () => {
    expect(can('auditor', 'cancel_sale')).toBe(false);
    expect(can('auditor', 'view_audit')).toBe(true);
  });
});
