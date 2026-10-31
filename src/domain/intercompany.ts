export interface IcLine {
  productId: string;
  sku: string;
  name: string;
  qty: number;
  unitPrice: number;
  shipped: number;
  received: number;
}

export type IcStatus = 'borrador' | 'autorizada' | 'en_transito' | 'recibida';

export interface IcOp {
  id: string;
  sellerId: string;
  buyerId: string;
  status: IcStatus;
  createdAt: string;
  lines: IcLine[];
  payment?: string;
  authorizedBy?: string;
  cfdi?: { uuid: string; cartaPorte: boolean; issuedAt: string };
}

/** Mapeo de productos entre catálogos de empresas distintas: una fila por producto equivalente. */
export type ProductMap = Array<Record<string, string>>;

export function mapProduct(map: ProductMap, fromCompany: string, productId: string, toCompany: string): string | undefined {
  return map.find((row) => row[fromCompany] === productId)?.[toCompany];
}

export function opTotals(op: IcOp) {
  const sum = (f: (l: IcLine) => number) => op.lines.reduce((s, l) => s + f(l), 0);
  const shipped = sum((l) => l.shipped);
  const received = sum((l) => l.received);
  return { total: sum((l) => l.qty * l.unitPrice), pieces: sum((l) => l.qty), shipped, received, pending: shipped - received };
}

/** Ventas intercompany a eliminar en la consolidación: toda operación documentada (no borrador). */
export function eliminationFor(ops: IcOp[]): number {
  return ops.filter((o) => o.status !== 'borrador').reduce((s, o) => s + opTotals(o).total, 0);
}
