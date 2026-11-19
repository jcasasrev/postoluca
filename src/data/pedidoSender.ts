import { pedidoBody, type PedidoBody } from '../api/pedidoBody';
import type { VentaContext } from '../api/ventaBody';
import { REJECTIONS } from './legacySim';
import type { RowSender } from './outbox';
import { repos } from './repositories';
import { classifySendError } from './saleSender';
import { warehouseCodes } from './warehouseCodes';
import type { BranchKey } from './types';

export interface PedidoSenderDeps {
  crearPedido(body: PedidoBody, idempotencyKey: string): Promise<{ duplicate: boolean; serverFolio?: string }>;
  context(): Omit<VentaContext, 'cajero' | 'kofu'>;
}

/**
 * Enviador de pedidos a otra bodega a `POST /pedidos/`. El cuerpo se arma desde el pedido guardado (fuente de verdad local), de modo que
 * reenviar manda siempre lo mismo con la misma `Idempotency-Key`. Solo la solicitud se graba; surtir y recibir siguen locales.
 */
export function createPedidoSender(deps: PedidoSenderDeps): RowSender {
  return async (row) => {
    const p = row.payload as { id: string };
    let t = await repos.transfer.byId(row.companyId, p.id);
    if (!t) return { kind: 'rejected', rejection: { ...REJECTIONS.INVALID, message: `No se encontró el pedido ${p.id} en este equipo.` } };
    // Pedido hecho antes de que existiera el folio de 10 dígitos: se le asigna y se guarda para que un reintento mande el mismo.
    if (!t.folio) { t = { ...t, folio: await repos.folio.next(row.companyId, t.requester as BranchKey, 'order') }; await repos.transfer.save(t); }
    const lines = [];
    for (const l of t.lines) {
      const prod = await repos.product.byId(row.companyId, l.productId);
      lines.push({ productId: l.productId, name: prod?.name ?? l.productId, qty: l.requested, unit1: prod?.unit1, unit2: prod?.unit2, rludpr: prod?.rludpr, tipr: prod?.tipr });
    }
    const ctx = deps.context();
    const requester = t.requester as BranchKey;
    const body = pedidoBody(
      { folio: t.folio!, createdAt: t.createdAt, note: t.note ?? '', lines, origin: asRef(warehouseCodes(t.supplier ?? "", requester)), destination: asRef(warehouseCodes(requester, requester)) },
      { ...ctx, cajero: t.requestedBy ?? '', kofu: t.requestedByCode ?? '' }
    );
    try {
      const r = await deps.crearPedido(body, row.idempotencyKey);
      return { kind: 'ok', serverRef: r.serverFolio ?? (r.duplicate ? 'duplicado' : undefined) };
    } catch (e) {
      return classifySendError(e);
    }
  };
}

const asRef = (w: { kosu: string; kobo: string }) => ({ sucursal: w.kosu, bodega: w.kobo });
