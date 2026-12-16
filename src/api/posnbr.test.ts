import { AxiosError, type AxiosAdapter } from 'axios';
import { describe, expect, it } from 'vitest';
import { createApiClient } from './client';
import { createPosnbr, mapCustomer, mapEmpresa, mapListaModalidades, mapLogin, pickCliente, mapModalidad, mapProduct, type RawCliente, type RawProducto } from './posnbr';

const raw: RawProducto = {
  codigo: 'ABRA000030000', descripcion: 'ABRAZ P/CAMBIO DOBLE C/GUIA', publico: 14, mayoreo: 13.7,
  familia: 'REF ', existencia: 66, codigosat: '25174700', unidadsat: 'H87', img: '', rludpr: 1, ud01pr: 'PZ', ud02pr: 'PZ'
};
const families = new Map([['REF', 'REFACCCIONES BICICLETA'], ['SER', 'SERVICIOS DE MANO DE OBRA']]);

describe('mapProduct', () => {
  it('conserva las unidades y la equivalencia (rludpr por defecto 1)', () => {
    expect(mapProduct({ ...raw, ud01pr: 'CJ ', ud02pr: 'PZ', rludpr: 12 }, 'bdc', 'principal', families)).toMatchObject({ unit1: 'CJ', unit2: 'PZ', rludpr: 12 });
    expect(mapProduct({ ...raw, rludpr: 0 }, 'bdc', 'principal', families).rludpr).toBe(1);
  });
  it('convierte pesos a centavos y limpia los códigos con relleno', () => {
    const p = mapProduct({ ...raw, codigo: '12601        ', publico: 130.5 }, 'bdc', 'principal', families);
    expect(p).toMatchObject({ id: '12601', sku: '12601', techCode: '12601', companyId: 'bdc', price: 13050 });
  });

  it('usa la descripción de la familia y pone la existencia en la bodega de la sucursal', () => {
    const p = mapProduct(raw, 'bdc', 'alterno', families);
    expect(p.family).toBe('REFACCCIONES BICICLETA');
    expect(p.stock).toEqual({ principal: 0, alterno: 66, transit: 0 });
  });

  it('usa img como imageUrl (recortada) y la ignora si está vacía o no es http(s)', () => {
    const url = 'https://i.postimg.cc/abc/X.png';
    expect(mapProduct({ ...raw, img: `${url}   ` }, 'bdc', 'principal', families).imageUrl).toBe(url);
    expect(mapProduct({ ...raw, img: '' }, 'bdc', 'principal', families).imageUrl).toBeUndefined();
    expect(mapProduct({ ...raw, img: 'javascript:alert(1)' }, 'bdc', 'principal', families).imageUrl).toBeUndefined();
  });

  it('una familia desconocida conserva su código y el índice de búsqueda no distingue acentos', () => {
    const p = mapProduct({ ...raw, familia: 'ZZZ ', descripcion: 'CAMBIÓ ÚNICO' }, 'bdc', 'principal', families);
    expect(p.family).toBe('ZZZ');
    expect(p.nameNorm).toContain('cambio unico');
  });

  it('conserva el tipo de producto (TIPR) del backend; sin él queda indefinido', () => {
    expect(mapProduct({ ...raw, TIPR: 'SSN ' }, 'bdc', 'principal', families).tipr).toBe('SSN');
    expect(mapProduct({ ...raw, TIPR: undefined }, 'bdc', 'principal', families).tipr).toBeUndefined();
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

const rawCli: RawCliente = {
  Codigo: '  RM0741203  ', RFC: 'SAE140213EAA ', RazonSocial: 'SERVICIOS DE AHORRO   ', Direccion: 'FRACC. ROSALES     ',
  Cpostal: 'C.P. 34195     ', DiasCredito: 0, CreditoTotal: 5000, Email: 'a@b.mx    ',
  FormaPago: 'TFO       ', UsoCFDI: 'G03       ', MetodoPago: 'PUE       ', RegimenFiscal: '   '
};

describe('mapCustomer', () => {
  it('recorta los campos con relleno, usa el código como id y pasa el crédito a centavos', () => {
    const c = mapCustomer(rawCli, 'bdc');
    expect(c).toMatchObject({
      id: 'RM0741203', companyId: 'bdc', name: 'SERVICIOS DE AHORRO', rfc: 'SAE140213EAA', creditLimit: 500000, balance: 0,
      email: 'a@b.mx', address: 'FRACC. ROSALES', zip: '34195', terms: 'Contado'
    });
    expect(c.cfdi).toEqual({ use: 'G03', regime: '', payMethod: 'PUE', payForm: 'TFO' });
  });

  it('sin crédito total queda en null y los días de crédito se reflejan en las condiciones', () => {
    expect(mapCustomer({ ...rawCli, CreditoTotal: 0 }, 'bdc').creditLimit).toBeNull();
    expect(mapCustomer({ ...rawCli, LVEN: 'TABPPP1P ' }, 'bdc').priceList).toBe('TABPPP1P');
    expect(mapCustomer(rawCli, 'bdc').priceList).toBeUndefined();
    const c = mapCustomer({ ...rawCli, DiasCredito: 30 }, 'bdc');
    expect(c.terms).toBe('Crédito 30 días');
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

  it('productosTodos recorre las páginas con el cursor hasta que no hay más', async () => {
    const calls: unknown[] = [];
    const adapter: AxiosAdapter = async (config) => {
      calls.push(config.params);
      const after = config.params?.after;
      const data = !after ? { data: [raw], nextCursor: 'A' } : after === 'A' ? { data: [raw], nextCursor: 'B' } : { data: [raw], nextCursor: null };
      return { data, status: 200, statusText: '', headers: {}, config };
    };
    const api = createPosnbr(createApiClient({ baseURL: 'http://x/api/posnbr', adapter }));
    expect(await api.productosTodos('100', '100', { limit: 1 })).toHaveLength(3);
    expect(calls).toEqual([{ limit: 1 }, { limit: 1, after: 'A' }, { limit: 1, after: 'B' }]);
  });

  it('productosTodos acepta el arreglo plano del backend sin paginar y corta si el cursor no avanza', async () => {
    expect(await client(() => [raw, raw]).productosTodos('100', '100')).toHaveLength(2);
    const stuck = client(() => ({ data: [raw], nextCursor: 'A' }));
    expect(await stuck.productosTodos('100', '100')).toHaveLength(2); // 2.ª página repite el cursor → se detiene
  });

  it('codifica la ruta del cliente y del código de barras', async () => {
    const urls: string[] = [];
    const api = client((u) => { urls.push(u); return []; });
    await api.barcode('100', '100', 'A/B 1');
    expect(urls[0]).toBe('/barcode/100/100/A%2FB%201');
  });

  it('desenvuelve la lista de clientes { success, customers }', async () => {
    const api = client(() => ({ success: true, customers: [rawCli] }));
    expect(await api.clientes()).toEqual([rawCli]);
  });

  it('clientesTodos pide page/limit y se detiene con una página corta o sin códigos nuevos', async () => {
    const calls: unknown[] = [];
    const mk = (c: string): RawCliente => ({ ...rawCli, Codigo: c });
    const adapter: AxiosAdapter = async (config) => {
      calls.push(config.params);
      const data = { success: true, customers: config.params.page === 1 ? [mk('A'), mk('B')] : [mk('C')] };
      return { data, status: 200, statusText: '', headers: {}, config };
    };
    const api = createPosnbr(createApiClient({ baseURL: 'http://x/api/posnbr', adapter }));
    expect(await api.clientesTodos({ limit: 2 })).toHaveLength(3);
    expect(calls).toEqual([{ page: 1, limit: 2 }, { page: 2, limit: 2 }]);
    // backend que ignora page: siempre las mismas filas → no hay bucle
    const same = client(() => ({ success: true, customers: [mk('A'), mk('B')] }));
    expect(await same.clientesTodos({ limit: 2 })).toHaveLength(2);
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

describe('login y modalidad', () => {
  const ok = { msg: 'Login Correcto', success: true, documento: [{ funcionario: 'JAVIER CASAS REVELES', kofu: 'JCR  ', MODALIDAD: 'TID01 ' }] };

  it('mapLogin lee usuario y modalidades y limpia el relleno', () => {
    expect(mapLogin(ok)).toEqual({ code: 'JCR', name: 'JAVIER CASAS REVELES', modalities: ['TID01'] });
  });

  it('mapLogin sin filas (el backend responde 200) = credenciales incorrectas', () => {
    expect(mapLogin({ msg: 'Login Correcto', success: true, documento: [] })).toBeNull();
    expect(mapLogin({ success: false })).toBeNull();
  });

  it('mapLogin junta varias modalidades sin repetir', () => {
    const r = mapLogin({ success: true, documento: [{ kofu: 'JCR', funcionario: 'J', MODALIDAD: 'TID01' }, { kofu: 'JCR', funcionario: 'J', MODALIDAD: 'TID02' }, { kofu: 'JCR', funcionario: 'J', MODALIDAD: 'TID01' }] });
    expect(r?.modalities).toEqual(['TID01', 'TID02']);
  });

  it('mapModalidad devuelve sucursal, bodega, caja y folios; sin caja es un error', () => {
    const m = mapModalidad('TID01', { Sucursal: '101', Bodega: '101', Caja: '01', FolioVenta: 'X01V229283', FolioDevolucion: 'X01D004960' });
    expect(m).toEqual({ code: 'TID01', kosu: '101', kobo: '101', register: '01', saleFolio: 'X01V229283', returnFolio: 'X01D004960' });
    expect(() => mapModalidad('TID01', { Sucursal: '101', Bodega: '101' })).toThrow(/modalidad/i);
  });

  it('login manda usuario y contraseña por POST; modalidad pide el código en la ruta', async () => {
    const seen: Array<{ url?: string; method?: string; data?: unknown }> = [];
    const adapter: AxiosAdapter = async (config) => {
      seen.push({ url: config.url, method: config.method, data: config.data });
      const data = config.url?.startsWith('/modalidad')
        ? { success: true, modalidad: [{ Sucursal: '101', Bodega: '101', Caja: '01', FolioVenta: 'X01V1', FolioDevolucion: 'X01D1' }] }
        : ok;
      return { data, status: 200, statusText: '', headers: {}, config };
    };
    const api = createPosnbr(createApiClient({ baseURL: 'http://x/api/posnbr', adapter }));
    expect((await api.login('JCR', 'QUERY'))?.code).toBe('JCR');
    expect((await api.modalidad('TID01')).kosu).toBe('101');
    expect(seen[0]).toMatchObject({ url: '/auth/login', method: 'post' });
    expect(JSON.parse(String(seen[0]!.data))).toEqual({ usuario: 'JCR', password: 'QUERY' });
    expect(seen[1]!.url).toBe('/modalidad/TID01');
  });
});

describe('empresa', () => {
  const emp = {
    EMPRESA: '01', CALLE: 'BLVD. FRANCISCO VILLA      ', NUM_EXT: '748       ', NUM_INT: '          ', COLONIA: 'MAXIMO GAMIZ FERNANDEZ   ',
    LOCALIDAD: 'VICTORIA DE DURANGO   ', ESTADO: 'DURANGO     ', CPOSTAL: '34230     ', RAZONSOCIAL: 'ANA TERESA HERRERA ALVAREZ DEL CASTILLO      ',
    RFC: 'HEAA890417RS4', LOGOTIPO: 'C:\PKFACTURE\LOGO.JPG', CVEREGIMEN: '612'
  };

  it('razón social para documentos, apodo para pantalla (con valor por defecto) y domicilio', () => {
    const e = mapEmpresa(emp);
    expect(e).toMatchObject({ legal: 'ANA TERESA HERRERA ALVAREZ DEL CASTILLO', rfc: 'HEAA890417RS4', regime: '612', zip: '34230', short: 'Bicicletas Don Nabor' });
    expect(e.address).toBe('BLVD. FRANCISCO VILLA No. 748, MAXIMO GAMIZ FERNANDEZ, C.P. 34230, VICTORIA DE DURANGO, DURANGO');
    expect(mapEmpresa({ ...emp, APODO: 'Don Nabor Centro   ' }).short).toBe('Don Nabor Centro');
    expect(e).not.toHaveProperty('logo');
  });

  it('sin razón social o RFC falla; empresa() desenvuelve la primera fila', async () => {
    expect(() => mapEmpresa({ ...emp, RFC: ' ' })).toThrow(/RFC/);
    const adapter: AxiosAdapter = async (config) => ({ data: { success: true, empresa: [emp] }, status: 200, statusText: '', headers: {}, config });
    const api = createPosnbr(createApiClient({ baseURL: 'http://x/api/posnbr', adapter }));
    expect((await api.empresa()).rfc).toBe('HEAA890417RS4');
  });
});

describe('tipo de cliente y consulta por código', () => {
  it('mapCustomer lee tipoCLiente y Descuento_Taller (porcentaje); sin tipo = público', () => {
    expect(mapCustomer({ ...rawCli, tipoCLiente: 'TALLER ', Descuento_Taller: 15 }, 'bdc')).toMatchObject({ type: 'taller', workshopDiscount: 15 });
    expect(mapCustomer({ ...rawCli, tipoCLiente: 'MAYOREO' }, 'bdc')).toMatchObject({ type: 'mayoreo' });
    expect(mapCustomer({ ...rawCli, tipoCLiente: 'PUBLICO', Descuento_Taller: 15 }, 'bdc')).toMatchObject({ type: 'publico' });
    expect(mapCustomer({ ...rawCli, tipoCLiente: null }, 'bdc').type).toBe('publico');
    expect(mapCustomer({ ...rawCli, tipoCLiente: 'TALLER', Descuento_Taller: 250 }, 'bdc').workshopDiscount).toBe(100);
    expect(mapCustomer({ ...rawCli, tipoCLiente: 'PUBLICO', Descuento_Taller: 15 }, 'bdc').workshopDiscount).toBeUndefined();
  });

  it('mapProduct guarda el precio de mayoreo en centavos', () => {
    expect(mapProduct(raw, 'bdc', 'principal', families).wholesale).toBe(1370);
  });

  it('pickCliente acepta varias formas y descarta respuestas sin datos del cliente', () => {
    expect(pickCliente({ success: true, customers: [rawCli] })).toEqual(rawCli);
    expect(pickCliente({ cliente: rawCli })).toEqual(rawCli);
    expect(pickCliente(rawCli)).toEqual(rawCli);
    expect(pickCliente({ success: true, message: 'Cliente obtenido correctamente' })).toBeNull();
    expect(pickCliente(null)).toBeNull();
  });

  it('cliente() pide /cliente/{codigo} y cae a /clientes/{codigo} si responde 404', async () => {
    const urls: string[] = [];
    const adapter: AxiosAdapter = async (config) => {
      urls.push(config.url ?? '');
      if (config.url?.startsWith('/cliente/')) {
        const response = { data: {}, status: 404, statusText: '', headers: {}, config };
        throw new AxiosError('x', '404', config, null, response);
      }
      return { data: { success: true, customers: [rawCli] }, status: 200, statusText: '', headers: {}, config };
    };
    const api = createPosnbr(createApiClient({ baseURL: 'http://x/api/posnbr', adapter }));
    expect((await api.cliente('A/B 1'))?.RFC).toBe('SAE140213EAA ');
    expect(urls).toEqual(['/cliente/A%2FB%201', '/clientes/A%2FB%201']);
  });
});

describe('ecuación y factores', () => {
  it('mapProduct interpreta ECUACION y mapCustomer guarda los factores', () => {
    expect(mapProduct({ ...raw, ECUACION: 'pp01ud*0.85#1   ' }, 'bdc', 'principal', families).priceRule).toEqual({ kind: 'public', factor: 0.85 });
    expect(mapProduct({ ...raw, ECUACION: 'pp01ud*desimpor#1' }, 'bdc', 'principal', families).priceRule).toEqual({ kind: 'wholesale', field: 'desimpor' });
    expect(mapProduct({ ...raw, ECUACION: 'pp01ud*desnal#1' }, 'bdc', 'principal', families).priceRule).toBeUndefined();
    expect(mapCustomer({ ...rawCli, DESIMPOR: 0.9, FABRICA: 0, LLAYCAM: 0.85 }, 'bdc').factors).toEqual({ desimpor: 0.9, fabrica: undefined, llaycam: 0.85 });
    expect(mapCustomer({ ...rawCli, DESIMPOR: 0, FABRICA: 0, LLAYCAM: 0 }, 'bdc').factors).toBeUndefined();
  });
});

describe('consulta de un cliente por código (formato real del backend)', () => {
  const body = {
    success: true, message: 'Cliente obtenido correctamente',
    cliente: { nombre: 'OSCAR MORALES GARCIA   ', rfc: 'MOGO840101UJ8', codigopostal: '34167   ', direccion: 'CALLE JOSE ANGEL LEAL 118', usocfdi: 'G01       ', regimenfiscal: '612', formapago: '99        ', metodopago: 'PPD       ', FABRICA: 0.79, LLAYCAM: 0.79, DESIMPOR: 0.79, DESNAL: 0.8, tipoCLiente: 'MAYOREO', Descuento_Taller: 0 }
  };
  it('pickCliente normaliza los campos en minúsculas y usa el código solicitado', () => {
    const raw = pickCliente(body, 'C50709')!;
    expect(raw).toMatchObject({ Codigo: 'C50709', RazonSocial: 'OSCAR MORALES GARCIA   ', RFC: 'MOGO840101UJ8', Cpostal: '34167   ', tipoCLiente: 'MAYOREO', DESIMPOR: 0.79 });
    expect(raw.CreditoTotal).toBeUndefined();
    const c = mapCustomer(raw, 'bdc');
    expect(c).toMatchObject({ id: 'C50709', type: 'mayoreo', zip: '34167', factors: { desimpor: 0.79, fabrica: 0.79, llaycam: 0.79 } });
  });
  it('sin datos del cliente (solo mensaje) sigue siendo null', () => {
    expect(pickCliente({ success: true, message: 'Cliente obtenido correctamente' }, 'X')).toBeNull();
  });
});

describe('especialMayoreo', () => {
  function client(handler: (url: string) => unknown) {
    const adapter: AxiosAdapter = async (config) => ({ data: handler(config.url ?? ''), status: 200, statusText: '', headers: {}, config });
    return createPosnbr(createApiClient({ baseURL: 'http://x/api/posnbr', adapter }));
  }
  const api = (data: unknown) => client(() => data);
  it('devuelve DM_MAY en centavos y la ruta se codifica', async () => {
    const urls: string[] = [];
    const a = client((u) => { urls.push(u); return { success: true, especialesMayoreo: [{ ELEMENTO: 'LLAN260290362', DM_MAY: 55, CODIGO: 'ESPMOTO_MAYOR' }] }; });
    expect(await a.especialMayoreo('LLAN260290362')).toBe(5500);
    expect(urls[0]).toBe('/especiales-mayoreo/LLAN260290362');
  });
  it('sin oferta o con DM_MAY inválido devuelve null', async () => {
    expect(await api({ success: true, especialesMayoreo: [] }).especialMayoreo('X')).toBeNull();
    expect(await api({ especialesMayoreo: [{ ELEMENTO: 'X', DM_MAY: 0 }] }).especialMayoreo('X')).toBeNull();
    expect(await api({ especialesMayoreo: [{ ELEMENTO: 'X', DM_MAY: 'abc' }] }).especialMayoreo('X')).toBeNull();
  });
});

describe('especialPublico', () => {
  function client(handler: (url: string) => unknown) {
    const adapter: AxiosAdapter = async (config) => ({ data: handler(config.url ?? ''), status: 200, statusText: '', headers: {}, config });
    return createPosnbr(createApiClient({ baseURL: 'http://x/api/posnbr', adapter }));
  }
  it('devuelve DM_PUB en centavos por /especiales-publico/:codigo', async () => {
    const urls: string[] = [];
    const a = client((u) => { urls.push(u); return { success: true, especialesPublico: [{ ELEMENTO: 'LLAN260290362', DM_PUB: 74, CODIGO: 'ESPMOTO_PUB  ' }] }; });
    expect(await a.especialPublico('LLAN260290362')).toBe(7400);
    expect(urls[0]).toBe('/especiales-publico/LLAN260290362');
  });
  it('sin oferta o DM_PUB inválido devuelve null', async () => {
    expect(await client(() => ({ especialesPublico: [] })).especialPublico('X')).toBeNull();
    expect(await client(() => ({ especialesPublico: [{ ELEMENTO: 'X', DM_PUB: 0 }] })).especialPublico('X')).toBeNull();
    expect(await client(() => ({ especialesPublico: [{ ELEMENTO: 'X', DM_PUB: 'abc' }] })).especialPublico('X')).toBeNull();
  });
});

describe('especialTaller', () => {
  function client(handler: (url: string) => unknown) {
    const adapter: AxiosAdapter = async (config) => ({ data: handler(config.url ?? ''), status: 200, statusText: '', headers: {}, config });
    return createPosnbr(createApiClient({ baseURL: 'http://x/api/posnbr', adapter }));
  }
  it('devuelve DM_TAL en centavos por /especiales-taller/:codigo; sin valor, null', async () => {
    const urls: string[] = [];
    const a = client((u) => { urls.push(u); return { especialesTaller: [{ ELEMENTO: 'X1', DM_TAL: 60 }] }; });
    expect(await a.especialTaller('X1')).toBe(6000);
    expect(urls[0]).toBe('/especiales-taller/X1');
    expect(await client(() => ({ especialesTaller: [] })).especialTaller('X1')).toBeNull();
    expect(await client(() => ({ especialesTaller: [{ ELEMENTO: 'X1', DM_TAL: 0 }] })).especialTaller('X1')).toBeNull();
  });
});

describe('articuloTaller', () => {
  function client(handler: (url: string) => unknown) {
    const adapter: AxiosAdapter = async (config) => ({ data: handler(config.url ?? ''), status: 200, statusText: '', headers: {}, config });
    return createPosnbr(createApiClient({ baseURL: 'http://x/api/posnbr', adapter }));
  }
  it('true si el artículo viene en la lista de taller y la ruta es /articulos-taller/:codigo', async () => {
    const urls: string[] = [];
    const a = client((u) => { urls.push(u); return { success: true, articulosTaller: [{ ELEMENTO: 'CAMA260710000' }] }; });
    expect(await a.articuloTaller('CAMA260710000')).toBe(true);
    expect(urls[0]).toBe('/articulos-taller/CAMA260710000');
  });
  it('false si la lista viene vacía; una respuesta sin lista es un error (no se asume nada)', async () => {
    expect(await client(() => ({ success: true, articulosTaller: [] })).articuloTaller('LLAN260290362')).toBe(false);
    await expect(client(() => ({ success: true })).articuloTaller('X')).rejects.toThrow();
  });
});

describe('mapListaModalidades (GET /lista-modalidades/)', () => {
  it('acepta arreglo en la raíz o en una llave, textos u objetos, y quita repetidos y vacíos', () => {
    expect(mapListaModalidades(['TID01 ', 'TI005', 'TID01', ''])).toEqual([{ code: 'TID01' }, { code: 'TI005' }]);
    expect(mapListaModalidades({ success: true, modalidades: [{ MODALIDAD: 'TI005 ', DESCRIPCION: 'SUCURSAL 005 ' }, { modalidad: 'TID01' }] }))
      .toEqual([{ code: 'TI005', name: 'SUCURSAL 005' }, { code: 'TID01' }]);
    expect(mapListaModalidades({ data: [{ codigo: 'X1' }] })).toEqual([{ code: 'X1' }]);
  });

  it('formato real del backend: arreglo bajo «modalidades» con sucursal y caja (y la versión anterior bajo «turnos»)', () => {
    const rows = [
      { MODALIDAD: 'TI001', ESUCURSAL: '001', EBODEGA: '001', ECAJA: '01' },
      { MODALIDAD: 'TI005', ESUCURSAL: '005', EBODEGA: '005', ECAJA: '05' }
    ];
    expect(mapListaModalidades({ success: true, turnos: rows })).toHaveLength(2);
    const real = { success: true, message: 'Modalidad Obtenidos correctamente:', modalidades: [
      { MODALIDAD: 'TI001', ESUCURSAL: '001', EBODEGA: '001', ECAJA: '01' },
      { MODALIDAD: 'TI005', ESUCURSAL: '005', EBODEGA: '005', ECAJA: '05' }
    ] };
    expect(mapListaModalidades(real)).toEqual([{ code: 'TI001', kosu: '001', register: '01' }, { code: 'TI005', kosu: '005', register: '05' }]);
  });

  it('success:false o sin arreglo es error', () => {
    expect(() => mapListaModalidades({ success: false, message: 'x' })).toThrow(/lista de modalidades/);
    expect(() => mapListaModalidades({ success: true })).toThrow(/inesperada/);
  });
});
