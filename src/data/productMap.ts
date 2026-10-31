import type { ProductMap } from '../domain/intercompany';

/** Equivalencias entre el catálogo de Bicicletas del Centro (bdc) y Refacciones La Rueda (rlr). */
export const PRODUCT_MAP: ProductMap = [
  { bdc: 'b1', rlr: 'r3' }, // cámaras
  { bdc: 'b2', rlr: 'r1' }, // cadenas
  { bdc: 'b4', rlr: 'r6' }, // cascos
  { bdc: 'b5', rlr: 'r7' }, // llantas
  { bdc: 'b7', rlr: 'r8' }, // luces
  { bdc: 'b8', rlr: 'r2' } // frenos / balatas
];
