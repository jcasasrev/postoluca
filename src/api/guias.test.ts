import { describe, expect, it } from 'vitest';
import { formatFechaGuia, mapGuiaLineas, mapGuias } from './guias';

describe('guías de traslado', () => {
  it('mapea la respuesta real de /guias-traslado/', () => {
    expect(mapGuias([{ IDMAEEDO: 5163149, NumDocumento: 'T60G001973', Sucursal: '100', Elaboro: 'LSC', Fecha: '2026-11-17T00:00:00.000Z', Piezas: 1, Partidas: 1 }]))
      .toEqual([{ idmaeedo: 5163149, folio: 'T60G001973', fecha: '2026-11-17', sucursal: '100', elaboro: 'LSC', piezas: 1, partidas: 1 }]);
  });

  it('descarta filas sin IDMAEEDO y duplicados; sin guías devuelve []', () => {
    const r = mapGuias([{ NumDocumento: 'X' }, { IDMAEEDO: 1, NumDocumento: ' A ', Piezas: '3', Partidas: 2 }, { IDMAEEDO: 1, NumDocumento: 'A' }]);
    expect(r).toEqual([{ idmaeedo: 1, folio: 'A', fecha: '', sucursal: '', elaboro: '', piezas: 3, partidas: 2 }]);
    expect(mapGuias([])).toEqual([]);
  });

  it('ordena por fecha descendente y formatea el día sin correrlo de zona', () => {
    const r = mapGuias([{ IDMAEEDO: 1, NumDocumento: 'A', Fecha: '2026-11-16T00:00:00.000Z' }, { IDMAEEDO: 2, NumDocumento: 'B', Fecha: '2026-11-17T00:00:00.000Z' }]);
    expect(r.map((g) => g.folio)).toEqual(['B', 'A']);
    expect(formatFechaGuia('2026-11-17')).toBe('17 nov 2026');
    expect(formatFechaGuia('')).toBe('—');
  });

  it('mapea el detalle quitando el relleno de la descripción y ordena por IDMAEDDO', () => {
    const r = mapGuiaLineas([
      { IDMAEEDO: 5, IDMAEDDO: 20, Codigo: 'B', Descripcion: 'DOS   ', Cantidad: 2, Unidad: 'PZ' },
      { IDMAEEDO: 5, IDMAEDDO: 10, Codigo: 'MAMO000040000', Descripcion: 'AMORTIGUADOR NHL125 TRASERO                      ', Cantidad: 1, Unidad: 'PZ' },
      { IDMAEEDO: 5, IDMAEDDO: 30, Descripcion: 'sin código' }
    ]);
    expect(r).toEqual([
      { idmaeddo: 10, codigo: 'MAMO000040000', descripcion: 'AMORTIGUADOR NHL125 TRASERO', cantidad: 1, unidad: 'PZ' },
      { idmaeddo: 20, codigo: 'B', descripcion: 'DOS', cantidad: 2, unidad: 'PZ' }
    ]);
  });
});
