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

import { canFulfillTransfer, canReceiveTransfer, transferNextStep, transferTasks } from './transfers';

describe('perspectiva por sucursal', () => {
  const base = { id: 'PED-1', createdAt: '2026-01-01', requester: 'principal', supplier: 'alterno', lines: [{ productId: 'a', requested: 2, shipped: 0 }], transferGuide: null, receptionGuides: [] };
  const shipped = { ...base, lines: [{ productId: 'a', requested: 2, shipped: 2 }], transferGuide: { id: 'GT-1', createdAt: '2026-01-02' } };

  it('solo la surtidora surte y solo la solicitante recibe', () => {
    expect(canFulfillTransfer(base, 'alterno')).toBe(true);
    expect(canFulfillTransfer(base, 'principal')).toBe(false);
    expect(canReceiveTransfer(base, 'principal')).toBe(false);
    expect(canReceiveTransfer(shipped, 'principal')).toBe(true);
    expect(canReceiveTransfer(shipped, 'alterno')).toBe(false);
    expect(canFulfillTransfer(shipped, 'alterno')).toBe(false);
  });
  it('cuenta las tareas propias y explica qué sigue', () => {
    expect(transferTasks([base, shipped], 'alterno')).toBe(1);
    expect(transferTasks([base, shipped], 'principal')).toBe(1);
    expect(transferNextStep(base, 'alterno')).toMatch(/te toca surtirlo/);
    expect(transferNextStep(base, 'principal')).toMatch(/solo puedes consultar/);
  });
});
