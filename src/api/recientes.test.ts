import { describe, expect, it } from 'vitest';
import { mapRecientes } from './recientes';

const row = (o: Record<string, unknown>) => ({ Id: 2131497, Fecha: '2026-12-17T00:00:00.000Z', NumDocumento: 'TI0T212596', Cliente: 'C0010000     ', Codigo: 'AGAR000040000', Descripcion: 'AGARRADERAS', Cantidad: 1, Vendedor: 'MCB', Hora: '11:31:52', ...o });

describe('GET /recientes/:sucursal', () => {
  it('agrupa las filas por documento, en el orden del servidor, sin precios', () => {
    const r = mapRecientes({ success: true, message: 'ok', recientes: [
      row({ Id: 2131518, NumDocumento: 'TI0T212604', Codigo: 'BICI120062350', Descripcion: 'BICICLETA 12', Hora: '16:00:28' }),
      row({}), row({ Codigo: 'AHO-002      ', Descripcion: 'AHORCADOR', Cantidad: 3 }), row({ Cantidad: 2 })
    ] });
    expect(r.map((d) => d.folio)).toEqual(['TI0T212604', 'TI0T212596']);
    expect(r[1]).toEqual({
      idmaeedo: '2131497', folio: 'TI0T212596', createdAt: '2026-12-17T11:31:52', customerCode: 'C0010000', seller: 'MCB', pieces: 6,
      lines: [{ code: 'AGAR000040000', name: 'AGARRADERAS', qty: 3 }, { code: 'AHO-002', name: 'AHORCADOR', qty: 3 }]
    });
  });

  it('hora corta, lista vacía y success:false', () => {
    expect(mapRecientes({ success: true, recientes: [row({ Hora: '9:05' })] })[0]!.createdAt).toBe('2026-12-17T09:05:00');
    expect(mapRecientes({ success: true, recientes: [] })).toEqual([]);
    expect(() => mapRecientes({ success: false })).toThrow();
  });
});
