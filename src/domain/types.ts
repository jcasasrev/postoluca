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
}

export interface CartLine {
  productId: string;
  qty: number;
  unitPrice: number;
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
