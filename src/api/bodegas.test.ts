import { describe, expect, it } from 'vitest';
import { mapBodegas } from './bodegas';

describe('GET /bodegas/', () => {
  it('limpia el nombre, arma el código KOSU/KOBO y descarta duplicados y filas sin código', () => {
    const r = mapBodegas([
      { KOSU: '101', KOBO: '101', NOKOBO: 'BODEGA TIENDA 01              ' },
      { KOSU: 'T01', KOBO: 'BT1', NOKOBO: 'TIANGUIS' },
      { KOSU: '101', KOBO: '101', NOKOBO: 'repetida' },
      { KOSU: '', KOBO: '9', NOKOBO: 'sin sucursal' }
    ]);
    expect(r).toEqual([
      { kosu: '101', kobo: '101', name: 'BODEGA TIENDA 01', code: '101/101' },
      { kosu: 'T01', kobo: 'BT1', name: 'TIANGUIS', code: 'T01/BT1' }
    ]);
  });
});
