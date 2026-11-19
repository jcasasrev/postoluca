import { describe, expect, it } from 'vitest';
import { mapPermiso } from './permisos';

describe('mapPermiso (respuesta supuesta de /permisos/:kous/:koop)', () => {
  it('banderas directas', () => {
    expect(mapPermiso(true)).toBe(true);
    expect(mapPermiso(1)).toBe(true);
    expect(mapPermiso('S')).toBe(true);
    expect(mapPermiso('N')).toBe(false);
    expect(mapPermiso(false)).toBe(false);
  });
  it('objeto con bandera', () => {
    expect(mapPermiso({ permiso: true })).toBe(true);
    expect(mapPermiso({ autorizado: 'N' })).toBe(false);
  });
  it('arreglo de filas: presente = autorizado; vacío = no; bandera negativa = no', () => {
    expect(mapPermiso({ permisos: [{ KOOP: 'ST000001' }] }, 'ST000001')).toBe(true);
    expect(mapPermiso({ permisos: [] }, 'ST000001')).toBe(false);
    expect(mapPermiso([{ KOOP: 'ST000001', ACTIVO: 'N' }], 'ST000001')).toBe(false);
    expect(mapPermiso([{ KOOP: 'OTRO' }], 'ST000001')).toBe(false);
  });
  it('valores desconocidos = sin permiso', () => {
    expect(mapPermiso(null)).toBe(false);
    expect(mapPermiso(undefined)).toBe(false);
    expect(mapPermiso('quizá')).toBe(false);
  });
});
