import { AxiosError, type AxiosAdapter } from 'axios';
import { describe, expect, it } from 'vitest';
import { createApiClient } from './client';
import { createPosnbr, mapCustomer, mapProduct, type RawProducto } from './posnbr';

const raw: RawProducto = {
  codigo: 'ABRA000030000', descripcion: 'ABRAZ P/CAMBIO DOBLE C/GUIA', publico: 14, mayoreo: 13.7,
  familia: 'REF ', existencia: 66, codigosat: '25174700', unidadsat: 'H87', img: '', rludpr: 1, ud01pr: 'PZ', ud02pr: 'PZ'
};
const families = new Map([['REF', 'REFACCCIONES BICICLETA'], ['SER', 'SERVICIOS DE MANO DE OBRA']]);

describe('mapProduct', () => {
  it('convierte pesos a centavos y limpia los códigos con relleno', () => {
    const p = mapProduct({ ...raw, codigo: '12601        ', publico: 130.5 }, 'bdc', 'principal', families);
    expect(p).toMatchObject({ id: '12601', sku: '12601', techCode: '12601', companyId: 'bdc', price: 13050 });
  });

  it('usa la descripción de la familia y pone la existencia en la bodega de la sucursal', () => {
    const p = mapProduct(raw, 'bdc', 'alterno', families);
    expect(p.family).toBe('REFACCCIONES BICICLETA');
    expect(p.stock).toEqual({ principal: 0, alterno: 66, transit: 0 });
  });

  it('una familia desconocida conserva su código y el índice de búsqueda no distingue acentos', () => {
    const p = mapProduct({ ...raw, familia: 'ZZZ ', descripcion: 'CAMBIÓ ÚNICO' }, 'bdc', 'principal', families);
    expect(p.family).toBe('ZZZ');
    expect(p.nameNorm).toContain('cambio unico');
  });

  it('la familia SER es servicio y no maneja existencia', () => {
    const p = mapProduct({ ...raw, familia: 'SER ', existencia: 0 }, 'bdc', 'principal', families);
    expect(p.service).toBe(true);
  });

  it('una existencia negativa o nula se toma como cero', () => {
    expect(mapProduct({ ...raw, existencia: -3 }, 'bdc', 'principal', families).stock.principal).toBe(0);
    expect(mapProduct({ ...raw, existencia: null as unknown as number }, 'bdc', 'principal', families).stock.principal).toBe(0);
  });

  it('un precio con decimales de punto flotante redondea al centavo', () => {
    expect(mapProduct({ ...raw, publico: 13.7 }, 'bdc', 'principal', families).price).toBe(1370);
    expect(mapProduct({ ...raw, publico: 0.29 }, 'bdc', 'principal', families).price).toBe(29);
  });
});

describe('mapCustomer', () => {
  it('recorta los campos con relleno y deja el crédito sin definir', () => {
    const c = mapCustomer({ nombre: '  HERRERA PONCE JOSE       ', rfc: 'HEPS7812187P0', telefono: '6144175630          ' }, 'bdc');
    expect(c).toMatchObject({ name: 'HERRERA PONCE JOSE', rfc: 'HEPS7812187P0', phone: '6144175630', companyId: 'bdc', creditLimit: null, balance: 0 });
  });

  it('el mismo RFC con distinto nombre produce ids distintos', () => {
    const a = mapCustomer({ nombre: 'A', rfc: 'XAXX010101000' }, 'bdc');
    const b = mapCustomer({ nombre: 'B', rfc: 'XAXX010101000' }, 'bdc');
    expect(a.id).not.toBe(b.id);
  });
});

describe('createPosnbr', () => {
  function client(handler: (url: string) => unknown, status = 200) {
    const adapter: AxiosAdapter = async (config) => {
      const response = { data: handler(config.url ?? ''), status, statusText: '', headers: {}, config };
      if (status >= 400) throw new AxiosError('x', String(status), config, null, response);
      return response;
    };
    return createPosnbr(createApiClient({ baseURL: 'http://x/api/posnbr', adapter }));
  }

  it('pide los productos con sucursal y bodega en la ruta', async () => {
    let url = '';
    const api = client((u) => { url = u; return [raw]; });
    expect(await api.productos('100', '100')).toHaveLength(1);
    expect(url).toBe('/productos/100/100');
  });

  it('codifica la ruta del cliente y del código de barras', async () => {
    const urls: string[] = [];
    const api = client((u) => { urls.push(u); return []; });
    await api.barcode('100', '100', 'A/B 1');
    expect(urls[0]).toBe('/barcode/100/100/A%2FB%201');
  });

  it('desenvuelve la lista de clientes { success, customers }', async () => {
    const api = client(() => ({ success: true, customers: [{ nombre: 'X', rfc: 'R' }] }));
    expect(await api.clientes()).toEqual([{ nombre: 'X', rfc: 'R' }]);
  });

  it('una respuesta con forma inesperada falla en vez de devolver basura', async () => {
    const api = client(() => ({ error: 'x' }));
    await expect(api.productos('100', '100')).rejects.toMatchObject({ kind: 'client' });
  });

  it('health devuelve true solo si la base está conectada', async () => {
    expect(await client(() => ({ success: true, status: 'connected' })).health()).toBe(true);
    expect(await client(() => ({ success: false, status: 'down' })).health()).toBe(false);
  });
});
