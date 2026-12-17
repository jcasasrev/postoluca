export type Role = 'admin' | 'store_manager' | 'cashier' | 'warehouse' | 'supervisor' | 'auditor';

export interface Product {
  id: string;
  companyId: string;
  sku: string;
  techCode?: string;
  name: string;
  family: string;
  price: number;
  service?: boolean;
  /** URL de la imagen del producto (campo `img` del backend); sin ella se muestra el icono. */
  imageUrl?: string;
}

export interface CartLine {
  productId: string;
  qty: number;
  unitPrice: number;
  /** Precio de lista (público) cuando el cliente tiene descuento de taller: la diferencia se muestra como descuento. */
  listPrice?: number;
  /** % de descuento por pago en efectivo/débito (familia BICI, `/descuentoefv/`) aceptado al agregar el artículo. */
  cashDiscount?: number;
}

export type PromotionKind = 'percent' | 'qty' | 'combo';

export interface Promotion {
  id: string;
  title: string;
  kind: PromotionKind;
  priority: number;
  validFrom: string;
  validTo: string;
  stackable: false;
  percent?: number;
  productIds?: string[];
  minQty?: number;
  comboPrice?: number;
}
