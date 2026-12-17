import { describe, expect, it } from 'vitest';
import type { SaleLine } from '../data/types';
import { buildPartidas } from './ventaBody';

const line = (o: Partial<SaleLine>): SaleLine => ({ productId: 'b1', name: 'Bici R26', sku: 'b1', qty: 1, price: 10000, returned: 0, ...o });

describe('descuento por partida en el cuerpo de la venta', () => {
  it('efectivo/débito o taller: precio de lista, descuento en pesos e importe neto', () => {
    // Bici de $5,000 con 10% por efectivo: se cobra a $4,500, 2 piezas.
    const { partidas, descuento } = buildPartidas([line({ qty: 2, price: 450000, listPrice: 500000 })]);
    expect(partidas[0]).toMatchObject({ precio: 5000, precioLista: 5000, descuento: 1000, porcentajedescuento: 10, importe: 9000, cantidad: 2 });
    expect(partidas[0]!.precio * partidas[0]!.cantidad - partidas[0]!.descuento).toBe(partidas[0]!.importe);
    expect(descuento).toBe(100000);
  });

  it('promoción prorrateada se suma al descuento de lista; sin descuento queda en cero', () => {
    const { partidas, descuento } = buildPartidas([
      line({ qty: 1, price: 8500, listPrice: 10000, discount: 500 }),
      line({ productId: 'b2', qty: 3, price: 2000 })
    ]);
    expect(partidas[0]).toMatchObject({ precio: 100, descuento: 20, porcentajedescuento: 20, importe: 80 });
    expect(partidas[1]).toMatchObject({ precio: 20, descuento: 0, porcentajedescuento: 0, importe: 60 });
    // Taller 15% sobre $99.99: el % sale de los importes, con 2 decimales.
    expect(buildPartidas([line({ price: 8499, listPrice: 9999 })]).partidas[0]!.porcentajedescuento).toBe(15);
    expect(descuento).toBe(2000);
  });
});
