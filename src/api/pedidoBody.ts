import { DEFAULT_TIPR, nulido, type VentaContext } from './ventaBody';

/** Almacén en el backend: sucursal (KOSU) y bodega (KOBO). */
export interface BodegaRef { sucursal: string; bodega: string }

/**
 * Cuerpo de `POST /pedidos/` (contrato SUPUESTO: se ajusta cuando se conozca el del backend; todo el mapeo vive aquí).
 * Pedido de mercancía a otra bodega: sin precios, solo cantidades solicitadas. `bodegaorigen` = la surtidora; `bodegadestino` = la solicitante.
 */
export interface PedidoBody {
  folio: string; fecha: string; sucursal: string; bodega: string; caja: string; modalidad: string; cajero: string; kofu: string;
  tipo: 'PEDIDO'; tipodoc: 'PEDIDO';
  bodegaorigen: BodegaRef; bodegadestino: BodegaRef; nota: string;
  partidas: Array<{ nulido: string; tipr: string; codigo: string; descripcion: string; cantidad: number; unidad1: string; unidad2: string; udtrpr: number; rludpr: number }>;
}

export interface PedidoInput {
  folio: string; createdAt: string; note: string; origin: BodegaRef; destination: BodegaRef;
  lines: Array<{ productId: string; name: string; qty: number; unit1?: string; unit2?: string; rludpr?: number; tipr?: string }>;
}

export function pedidoBody(p: PedidoInput, ctx: VentaContext): PedidoBody {
  return {
    folio: p.folio, fecha: p.createdAt, sucursal: ctx.kosu, bodega: ctx.kobo, caja: ctx.caja, modalidad: ctx.modalidad, cajero: ctx.cajero, kofu: ctx.kofu,
    tipo: 'PEDIDO', tipodoc: 'PEDIDO', bodegaorigen: p.origin, bodegadestino: p.destination, nota: p.note,
    partidas: p.lines.map((l, i) => ({
      nulido: nulido(i), tipr: l.tipr || DEFAULT_TIPR, codigo: l.productId, descripcion: l.name, cantidad: l.qty,
      unidad1: l.unit1 || 'PZ', unidad2: l.unit2 || 'PZ', udtrpr: 1, rludpr: l.rludpr && l.rludpr > 0 ? l.rludpr : 1
    }))
  };
}
