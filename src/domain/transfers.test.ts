import { describe, expect, it } from 'vitest';
import { transferStatus, transferTotals, type Transfer } from './transfers';

const base: Transfer = {
  id: 'PED-1', createdAt: '2026-10-20T10:00:00Z',
  lines: [{ productId: 'a', requested: 10, shipped: 0 }],
  transferGuide: null, receptionGuides: []
};
const shipped: Transfer = { ...base, lines: [{ productId: 'a', requested: 10, shipped: 10 }], transferGuide: { id: 'GT-1', createdAt: '2026-10-21T10:00:00Z' } };

describe('transfers', () => {
  it('sin guía es solicitud', () => expect(transferStatus(base)).toBe('solicitud'));
  it('con guía y nada recibido es en_transito', () => expect(transferStatus(shipped)).toBe('en_transito'));
  it('recibido parcial es recepcion_parcial', () => {
    const t = { ...shipped, receptionGuides: [{ id: 'GR-1', createdAt: '2026-10-22T10:00:00Z', lines: [{ productId: 'a', qty: 6 }] }] };
    expect(transferStatus(t)).toBe('recepcion_parcial');
    expect(transferTotals(t)).toEqual({ requested: 10, shipped: 10, received: 6, pending: 4 });
  });
  it('recibido completo es recibida', () => {
    const t = { ...shipped, receptionGuides: [{ id: 'GR-1', createdAt: '2026-10-22T10:00:00Z', lines: [{ productId: 'a', qty: 10 }] }] };
    expect(transferStatus(t)).toBe('recibida');
  });
});
