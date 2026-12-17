import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../data/db';
import { seedIfEmpty } from '../data/seed';
import { repos } from '../data/repositories';
import { clearProductIndex } from '../data/repositories/product.repo';

const posnbr = vi.hoisted(() => ({ cliente: vi.fn(), especialMayoreo: vi.fn(), especialPublico: vi.fn(), especialTaller: vi.fn(), articuloTaller: vi.fn() }));
vi.mock('../api', () => ({ API_MODE: 'api', posnbr, catalogSource: () => ({}), setToken: () => {} }));

import { useCart } from './cart';

const ctx = { companyId: 'bdc', branch: 'principal' as const, allowNoStock: true };

beforeEach(async () => {
  await seedIfEmpty();
  useCart.getState().clear();
  posnbr.cliente.mockReset();
  posnbr.especialMayoreo.mockReset();
  posnbr.especialMayoreo.mockResolvedValue(null);
  posnbr.especialTaller.mockReset();
  posnbr.especialTaller.mockResolvedValue(null);
  posnbr.especialPublico.mockReset();
  posnbr.especialPublico.mockResolvedValue(null);
  posnbr.articuloTaller.mockReset();
  posnbr.articuloTaller.mockResolvedValue(true);
  const p =(await repos.product.byId('bdc', 'b1'))!;
  await db.products.put({ ...p, price: 10000, wholesale: 8000 });
  clearProductIndex();
  await db.customers.bulkPut([
    { id: 'T1', companyId: 'bdc', name: 'Taller', rfc: '', creditLimit: null, terms: 'Contado', balance: 0, type: 'taller', workshopDiscount: 15 },
    { id: 'M1', companyId: 'bdc', name: 'Mayorista', rfc: '', creditLimit: null, terms: 'Contado', balance: 0, type: 'mayoreo' }
  ]);
});

describe('lista de precio del cliente en el ticket', () => {
  it('al elegir un taller se reprecian las partidas y las nuevas nacen con su precio', async () => {
    const prod = (await repos.product.byId('bdc', 'b1'))!;
    useCart.getState().add(prod, ctx);
    posnbr.cliente.mockResolvedValue(null);
    await useCart.getState().selectCustomer('bdc', 'T1');
    expect(useCart.getState().lines[0]!.unitPrice).toBe(8500);
    expect(useCart.getState().lines[0]!.listPrice).toBe(10000); // para rotular el descuento en el ticket
    const other = (await repos.product.byId('bdc', 'b2'))!;
    useCart.getState().add(other, ctx);
    expect(useCart.getState().lines[1]!.unitPrice).toBe(Math.round(other.price * 0.85));
  });

  it('mayoreo usa el precio de mayoreo y volver a público restaura el precio', async () => {
    const prod = (await repos.product.byId('bdc', 'b1'))!;
    useCart.getState().add(prod, ctx);
    posnbr.cliente.mockResolvedValue(null);
    await useCart.getState().selectCustomer('bdc', 'M1');
    expect(useCart.getState().lines[0]!.unitPrice).toBe(8000);
    expect(useCart.getState().lines[0]!.listPrice).toBeUndefined(); // mayoreo es una lista, no un descuento
    await useCart.getState().selectCustomer('bdc', 'public');
    expect(useCart.getState().lines[0]!.unitPrice).toBe(10000);
  });

  it('cada nota reconsulta al cliente: si su descuento cambió se reprecia y se avisa', async () => {
    const prod = (await repos.product.byId('bdc', 'b1'))!;
    useCart.getState().add(prod, ctx);
    posnbr.cliente.mockResolvedValue(null);
    await useCart.getState().selectCustomer('bdc', 'T1');
    posnbr.cliente.mockResolvedValue({ Codigo: 'T1', RFC: '', RazonSocial: 'Taller', DiasCredito: 0, CreditoTotal: 0, tipoCLiente: 'TALLER', Descuento_Taller: 20 });
    expect(await useCart.getState().syncPricing('bdc', true)).toBe(true);
    expect(useCart.getState().lines[0]!.unitPrice).toBe(8000);
    expect(await useCart.getState().syncPricing('bdc', true)).toBe(false); // sin cambios
    expect(posnbr.cliente).toHaveBeenCalledWith('T1');
  });

  it('si el backend no responde se conserva el precio local', async () => {
    const prod = (await repos.product.byId('bdc', 'b1'))!;
    useCart.getState().add(prod, ctx);
    posnbr.cliente.mockRejectedValue(new Error('caído'));
    await useCart.getState().selectCustomer('bdc', 'T1');
    expect(useCart.getState().lines[0]!.unitPrice).toBe(8500);
  });
});

describe('ecuación de mayoreo en el ticket', () => {
  it('un mayorista paga mayoreo × su factor según la ecuación del producto', async () => {
    const p = (await repos.product.byId('bdc', 'b1'))!;
    await db.products.put({ ...p, price: 10000, wholesale: 8000, priceRule: { kind: 'wholesale', field: 'desimpor' } });
    const o = (await repos.product.byId('bdc', 'b2'))!;
    await db.products.put({ ...o, price: 20000, wholesale: 16000, priceRule: { kind: 'public', factor: 0.85 } });
    clearProductIndex();
    await db.customers.put({ id: 'M2', companyId: 'bdc', name: 'May', rfc: '', creditLimit: null, terms: 'Contado', balance: 0, type: 'mayoreo', factors: { desimpor: 0.9 } });
    posnbr.cliente.mockResolvedValue(null);
    useCart.getState().add((await repos.product.byId('bdc', 'b1'))!, ctx);
    useCart.getState().add((await repos.product.byId('bdc', 'b2'))!, ctx);
    await useCart.getState().selectCustomer('bdc', 'M2');
    expect(useCart.getState().lines.map((l) => l.unitPrice)).toEqual([7200, 17000]);
  });
});

describe('cliente guardado sin tipo (lista vieja): la consulta por código lo corrige', () => {
  it('CAMA260710000 con ecuación llaycam y cliente C50709 cobra mayoreo × 0.79', async () => {
    const p = (await repos.product.byId('bdc', 'b1'))!;
    await db.products.put({ ...p, price: 5000, wholesale: 5012, priceRule: { kind: 'wholesale', field: 'llaycam' } });
    clearProductIndex();
    await db.customers.put({ id: 'C50709', companyId: 'bdc', name: 'OSCAR', rfc: '', creditLimit: null, terms: 'Contado', balance: 0 });
    posnbr.cliente.mockResolvedValue({ Codigo: 'C50709', RazonSocial: 'OSCAR', RFC: 'X', tipoCLiente: 'MAYOREO', FABRICA: 0.79, LLAYCAM: 0.79, DESIMPOR: 0.79 });
    useCart.getState().add((await repos.product.byId('bdc', 'b1'))!, ctx);
    await useCart.getState().selectCustomer('bdc', 'C50709');
    expect(useCart.getState().lines[0]!.unitPrice).toBe(3959);
  });
});

describe('descuento de taller solo en artículos de la lista', () => {
  const flush = () => new Promise((r) => setTimeout(r, 20));

  it('un artículo fuera de la lista se cobra a precio público, sin descuento ni marca', async () => {
    posnbr.cliente.mockResolvedValue(null);
    posnbr.articuloTaller.mockImplementation(async (id: string) => id === 'b1');
    useCart.getState().add((await repos.product.byId('bdc', 'b1'))!, ctx);
    useCart.getState().add((await repos.product.byId('bdc', 'b2'))!, ctx);
    await useCart.getState().selectCustomer('bdc', 'T1');
    const [a, b] = useCart.getState().lines;
    expect(a).toMatchObject({ unitPrice: 8500, listPrice: 10000 });
    expect(b!.unitPrice).toBe((await repos.product.byId('bdc', 'b2'))!.price);
    expect(b!.listPrice).toBeUndefined();
  });

  it('un artículo agregado después se reprecia al conocer su elegibilidad', async () => {
    posnbr.cliente.mockResolvedValue(null);
    posnbr.articuloTaller.mockResolvedValue(false);
    await useCart.getState().selectCustomer('bdc', 'T1');
    useCart.getState().add((await repos.product.byId('bdc', 'b1'))!, ctx);
    await flush();
    expect(useCart.getState().lines[0]!.unitPrice).toBe(10000);
  });

  it('sin respuesta se conserva el descuento del cliente; público y mayoreo ignoran la lista', async () => {
    posnbr.cliente.mockResolvedValue(null);
    posnbr.articuloTaller.mockRejectedValue(new Error('caído'));
    useCart.getState().add((await repos.product.byId('bdc', 'b1'))!, ctx);
    await useCart.getState().selectCustomer('bdc', 'T1');
    expect(useCart.getState().lines[0]!.unitPrice).toBe(8500);
    posnbr.articuloTaller.mockClear();
    await useCart.getState().selectCustomer('bdc', 'M1');
    expect(useCart.getState().lines[0]!.unitPrice).toBe(8000);
    expect(posnbr.articuloTaller).not.toHaveBeenCalled();
  });

  it('al cobrar se reconsulta: si el artículo salió de la lista se avisa del cambio de precio', async () => {
    posnbr.cliente.mockResolvedValue(null);
    useCart.getState().add((await repos.product.byId('bdc', 'b1'))!, ctx);
    await useCart.getState().selectCustomer('bdc', 'T1');
    posnbr.articuloTaller.mockResolvedValue(false);
    expect(await useCart.getState().syncPricing('bdc', true)).toBe(true);
    expect(useCart.getState().lines[0]!.unitPrice).toBe(10000);
    expect(posnbr.articuloTaller).toHaveBeenCalledWith('b1');
  });
});

describe('precio especial de taller (DM_TAL)', () => {
  const flush = () => new Promise((r) => setTimeout(r, 20));

  it('reemplaza el precio, anula el descuento del cliente y no se rotula como descuento', async () => {
    posnbr.cliente.mockResolvedValue(null);
    posnbr.especialTaller.mockResolvedValue(6000);
    useCart.getState().add((await repos.product.byId('bdc', 'b1'))!, ctx);
    await useCart.getState().selectCustomer('bdc', 'T1');
    expect(useCart.getState().lines[0]!.unitPrice).toBe(6000); // no 8500 (15 %)
    expect(useCart.getState().lines[0]!.listPrice).toBeUndefined();
  });

  it('un artículo agregado después se reprecia; sin oferta o sin red sigue el descuento del cliente', async () => {
    posnbr.cliente.mockResolvedValue(null);
    await useCart.getState().selectCustomer('bdc', 'T1');
    posnbr.especialTaller.mockResolvedValue(6000);
    useCart.getState().add((await repos.product.byId('bdc', 'b1'))!, ctx);
    await flush();
    expect(useCart.getState().lines[0]!.unitPrice).toBe(6000);
    posnbr.especialTaller.mockRejectedValue(new Error('caído'));
    await useCart.getState().selectCustomer('bdc', 'T1');
    expect(useCart.getState().lines[0]!.unitPrice).toBe(8500);
  });

  it('público y mayoreo no la consultan', async () => {
    posnbr.cliente.mockResolvedValue(null);
    useCart.getState().add((await repos.product.byId('bdc', 'b1'))!, ctx);
    await useCart.getState().selectCustomer('bdc', 'M1');
    await useCart.getState().selectCustomer('bdc', 'public');
    expect(posnbr.especialTaller).not.toHaveBeenCalled();
  });
});

describe('oferta especial de público (DM_PUB)', () => {
  const flush = () => new Promise((r) => setTimeout(r, 20));

  it('en venta a público reemplaza el precio público al agregar y no se muestra como descuento', async () => {
    posnbr.especialPublico.mockResolvedValue(7400);
    useCart.getState().add((await repos.product.byId('bdc', 'b1'))!, ctx);
    await flush();
    expect(useCart.getState().lines[0]).toMatchObject({ unitPrice: 7400 });
    expect(useCart.getState().lines[0]!.listPrice).toBeUndefined();
    expect(posnbr.especialPublico).toHaveBeenCalledWith('b1');
  });

  it('sin oferta o sin red cobra el precio público', async () => {
    useCart.getState().add((await repos.product.byId('bdc', 'b1'))!, ctx);
    await flush();
    expect(useCart.getState().lines[0]!.unitPrice).toBe(10000);
    posnbr.especialPublico.mockRejectedValue(new Error('caído'));
    await useCart.getState().syncPricing('bdc', true);
    expect(useCart.getState().lines[0]!.unitPrice).toBe(10000);
  });

  it('taller y mayoreo no la usan ni la consultan; al volver a público no se arrastra la de otra lista', async () => {
    posnbr.especialPublico.mockResolvedValue(7400);
    posnbr.cliente.mockResolvedValue(null);
    useCart.getState().add((await repos.product.byId('bdc', 'b1'))!, ctx);
    await flush();
    posnbr.especialPublico.mockClear();
    await useCart.getState().selectCustomer('bdc', 'T1');
    expect(useCart.getState().lines[0]!.unitPrice).toBe(8500);
    await useCart.getState().selectCustomer('bdc', 'M1');
    expect(useCart.getState().lines[0]!.unitPrice).toBe(8000);
    expect(posnbr.especialPublico).not.toHaveBeenCalled();
    await useCart.getState().selectCustomer('bdc', 'public');
    expect(useCart.getState().lines[0]!.unitPrice).toBe(7400);
  });

  it('al cobrar se reconsulta: si apareció una oferta se avisa del cambio de precio', async () => {
    useCart.getState().add((await repos.product.byId('bdc', 'b1'))!, ctx);
    await flush();
    posnbr.especialPublico.mockResolvedValue(7400);
    expect(await useCart.getState().syncPricing('bdc', true)).toBe(true);
    expect(useCart.getState().lines[0]!.unitPrice).toBe(7400);
  });
});

describe('oferta especial de mayoreo (DM_MAY)', () => {
  const prep = async () => {
    const p = (await repos.product.byId('bdc', 'b1'))!;
    await db.products.put({ ...p, price: 9700, wholesale: 9681, priceRule: { kind: 'wholesale', field: 'llaycam' } });
    clearProductIndex();
    await db.customers.put({ id: 'M3', companyId: 'bdc', name: 'May', rfc: '', creditLimit: null, terms: 'Contado', balance: 0, type: 'mayoreo', factors: { llaycam: 0.79 } });
    posnbr.cliente.mockResolvedValue(null);
  };
  const flush = () => new Promise((r) => setTimeout(r, 20));

  it('reemplaza la lista y la ecuación sin ningún cálculo', async () => {
    await prep();
    posnbr.especialMayoreo.mockResolvedValue(5500);
    useCart.getState().add((await repos.product.byId('bdc', 'b1'))!, ctx);
    await useCart.getState().selectCustomer('bdc', 'M3');
    expect(useCart.getState().lines[0]!.unitPrice).toBe(5500);
    expect(useCart.getState().lines[0]!.listPrice).toBeUndefined();
  });

  it('un producto agregado después de elegir al mayorista se reprecia con su oferta', async () => {
    await prep();
    await useCart.getState().selectCustomer('bdc', 'M3');
    posnbr.especialMayoreo.mockResolvedValue(5500);
    useCart.getState().add((await repos.product.byId('bdc', 'b1'))!, ctx);
    await flush();
    expect(useCart.getState().lines[0]!.unitPrice).toBe(5500);
  });

  it('sin oferta o sin red cobra la lista normal; público ignora la oferta', async () => {
    await prep();
    useCart.getState().add((await repos.product.byId('bdc', 'b1'))!, ctx);
    await useCart.getState().selectCustomer('bdc', 'M3');
    expect(useCart.getState().lines[0]!.unitPrice).toBe(Math.round(9681 * 0.79));
    posnbr.especialMayoreo.mockRejectedValue(new Error('caído'));
    await useCart.getState().syncPricing('bdc', true);
    expect(useCart.getState().lines[0]!.unitPrice).toBe(Math.round(9681 * 0.79));
    posnbr.especialMayoreo.mockResolvedValue(5500);
    await useCart.getState().selectCustomer('bdc', 'public');
    expect(useCart.getState().lines[0]!.unitPrice).toBe(9700);
  });

  it('al cobrar se reconsulta: si apareció una oferta se avisa del cambio de precio', async () => {
    await prep();
    useCart.getState().add((await repos.product.byId('bdc', 'b1'))!, ctx);
    await useCart.getState().selectCustomer('bdc', 'M3');
    posnbr.especialMayoreo.mockResolvedValue(5500);
    expect(await useCart.getState().syncPricing('bdc', true)).toBe(true);
    expect(useCart.getState().lines[0]!.unitPrice).toBe(5500);
    expect(posnbr.especialMayoreo).toHaveBeenCalledWith('b1');
  });
});

describe('descuento por efectivo/débito (BICI)', () => {
  it('la partida nace con el %, tacha el precio normal y lo conserva al cambiar de cliente', async () => {
    const prod = (await repos.product.byId('bdc', 'b1'))!;
    useCart.getState().add(prod, ctx, 10);
    expect(useCart.getState().lines[0]).toMatchObject({ unitPrice: 9000, listPrice: 10000, cashDiscount: 10 });
    useCart.getState().add(prod, ctx); // otra pieza: misma partida, mismo descuento
    expect(useCart.getState().lines[0]).toMatchObject({ qty: 2, unitPrice: 9000 });
    posnbr.cliente.mockResolvedValue(null);
    await useCart.getState().selectCustomer('bdc', 'T1'); // taller 15% y luego 10% por efectivo
    expect(useCart.getState().lines[0]).toMatchObject({ unitPrice: 7650, listPrice: 10000, cashDiscount: 10 });
    await useCart.getState().selectCustomer('bdc', 'public');
    expect(useCart.getState().lines[0]).toMatchObject({ unitPrice: 9000, listPrice: 10000 });
  });

  it('sin descuento la partida queda con el precio normal', async () => {
    const prod = (await repos.product.byId('bdc', 'b1'))!;
    useCart.getState().add(prod, ctx, undefined);
    expect(useCart.getState().lines[0]).toEqual({ productId: 'b1', qty: 1, unitPrice: 10000 });
  });
});
