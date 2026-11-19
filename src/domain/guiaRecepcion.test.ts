import { describe, expect, it } from 'vitest';
import { evaluarRecepcion, parseRecibida } from './guiaRecepcion';

const lineas = [{ idmaeddo: 1, codigo: 'A', cantidad: 10 }, { idmaeddo: 2, codigo: 'B', cantidad: 2 }];

describe('recepción de guías', () => {
  it('acepta igual, menor o cero; rechaza mayor, negativos y texto', () => {
    expect(parseRecibida('10', 10)).toEqual({ value: 10 });
    expect(parseRecibida('0', 10)).toEqual({ value: 0 });
    expect(parseRecibida('2.5', 10)).toEqual({ value: 2.5 });
    expect(parseRecibida('', 10)).toEqual({ value: null });
    expect(parseRecibida('11', 10).error).toMatch(/mayor/);
    expect(parseRecibida('-1', 10).error).toBeTruthy();
    expect(parseRecibida('abc', 10).error).toBeTruthy();
  });

  it('completa: todo igual, sin motivo', () => {
    const r = evaluarRecepcion(lineas, { '1': '10', '2': '2' });
    expect(r).toMatchObject({ completo: true, faltantes: 0, estado: 'completa', requiereMotivo: false });
  });

  it('parcial: faltantes exigen motivo', () => {
    const r = evaluarRecepcion(lineas, { '1': '8', '2': '0' });
    expect(r).toMatchObject({ completo: true, recibidasTotal: 8, faltantes: 4, estado: 'parcial', requiereMotivo: true });
  });

  it('sin recibir: todo en cero', () => {
    expect(evaluarRecepcion(lineas, { '1': '0', '2': '0' })).toMatchObject({ estado: 'sin_recibir', requiereMotivo: true });
  });

  it('incompleta si falta una partida o alguna excede', () => {
    expect(evaluarRecepcion(lineas, { '1': '10' }).completo).toBe(false);
    const r = evaluarRecepcion(lineas, { '1': '11', '2': '1' });
    expect(r.completo).toBe(false);
    expect(r.errores['1']).toMatch(/mayor/);
  });
});
