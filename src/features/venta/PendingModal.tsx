import { useEffect, useState } from 'react';
import { repos } from '../../data/repositories';
import type { PendingSale } from '../../data/types';
import { cartCount, cartTotal } from '../../domain/cart';
import { formatMoney } from '../../domain/money';
import { useCart } from '../../stores/cart';
import { useToast } from '../../stores/ui';
import { Confirm } from '../../ui/Confirm';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { useSaleContext } from './useSaleContext';

const timeFmt = new Intl.DateTimeFormat('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false });

export function PendingModal({ open, onClose, onChanged, onNewSale }: { open: boolean; onClose(): void; onChanged(): void; onNewSale(): void }) {
  const ctx = useSaleContext();
  const { lines, resume } = useCart();
  const show = useToast((s) => s.show);
  const [list, setList] = useState<PendingSale[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState<{ kind: 'recover' | 'delete'; id: string } | null>(null);

  const reload = async () => {
    setList(await repos.pendingSale.listByBranch(ctx.companyId, ctx.branchKey));
    const cs = await repos.customer.list(ctx.companyId);
    setNames(Object.fromEntries(cs.map((c) => [c.id, c.name])));
  };
  useEffect(() => { if (open) void reload(); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const doRecover = async (id: string) => {
    await resume(ctx.companyId, id);
    onChanged();
    onClose();
    show(`Venta pendiente ${id} recuperada.`);
  };
  const doDelete = async (id: string) => {
    await repos.pendingSale.remove(ctx.companyId, id);
    await reload();
    onChanged();
    show(`Venta pendiente ${id} eliminada.`);
  };

  return (
    <>
      <Modal
        open={open} onClose={onClose} title="Ventas pendientes" className="pending-modal"
        sub={`${ctx.company?.short}, ${ctx.branch?.name}. No reservan inventario.`}
        footer={<>
          <button className="btn btn-outline" onClick={onClose}>Cerrar</button>
          <button className="btn btn-primary" onClick={() => { onClose(); onNewSale(); }}>Nueva venta</button>
        </>}
      >
        <div className="pending-list">
          {list.map((p) => (
            <div key={p.id} className="pending-item">
              <div className="pending-item-top"><strong>{p.id}</strong><span className="tag muted">{timeFmt.format(new Date(p.createdAt))}</span></div>
              <div className="pending-item-main">
                <span>{names[p.customerId] ?? 'Público en general'}, {cartCount(p.lines)} {cartCount(p.lines) === 1 ? 'artículo' : 'artículos'}</span>
                <strong>{formatMoney(cartTotal(p.lines))}</strong>
              </div>
              <div className="pending-item-foot">
                <span>Guardada hoy, turno {ctx.shift?.number}</span>
                <span className="pending-item-actions">
                  <button className="pending-delete" aria-label={`Eliminar ${p.id}`} onClick={() => setConfirm({ kind: 'delete', id: p.id })}><Icon name="i-trash" /></button>
                  <button className="pending-recover" onClick={() => (lines.length ? setConfirm({ kind: 'recover', id: p.id }) : void doRecover(p.id))}>Recuperar</button>
                </span>
              </div>
            </div>
          ))}
          {list.length === 0 && (
            <div className="pending-empty">No hay ventas pendientes en esta sucursal. Guarda una venta con F3 para recuperarla después.</div>
          )}
        </div>
        <div className="callout"><Icon name="i-info" /><p>Una venta pendiente no reserva inventario. Se puede recuperar y cobrar desde cualquier terminal de la sucursal.</p></div>
      </Modal>
      <Confirm
        open={confirm !== null} onClose={() => setConfirm(null)}
        title={confirm?.kind === 'delete' ? 'Eliminar venta pendiente' : 'Recuperar venta pendiente'}
        message={confirm?.kind === 'delete'
          ? `${confirm.id} se eliminará de forma definitiva. El inventario no se modificó al guardarla.`
          : `El ticket en curso tiene ${cartCount(lines)} artículos. Al recuperar ${confirm?.id} se reemplazará ese contenido.`}
        confirmLabel={confirm?.kind === 'delete' ? `Eliminar ${confirm.id}` : `Recuperar ${confirm?.id}`}
        onConfirm={() => confirm && (confirm.kind === 'delete' ? void doDelete(confirm.id) : void doRecover(confirm.id))}
      />
    </>
  );
}
