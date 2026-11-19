import { useEffect, useState } from 'react';
import { listPending, recoverPending, removeLocalPending, type PendingItem } from '../../data/pendingSales';
import { cartCount } from '../../domain/cart';
import { formatMoney } from '../../domain/money';
import { pendingStamp } from '../../domain/pendingDate';
import { useCart } from '../../stores/cart';
import { useToast } from '../../stores/ui';
import { Confirm } from '../../ui/Confirm';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { useSaleContext } from './useSaleContext';

export function PendingModal({ open, onClose, onChanged, onNewSale }: { open: boolean; onClose(): void; onChanged(): void; onNewSale(): void }) {
  const ctx = useSaleContext();
  const { lines, load } = useCart();
  const show = useToast((s) => s.show);
  const [list, setList] = useState<PendingItem[]>([]);
  const [offline, setOffline] = useState(false);
  const [loading, setLoading] = useState(false);
  const [confirm, setConfirm] = useState<{ kind: 'recover' | 'delete'; item: PendingItem } | null>(null);

  const reload = async () => {
    setLoading(true);
    const r = await listPending(ctx.companyId, ctx.branchKey);
    setList(r.items);
    setOffline(r.offline);
    setLoading(false);
  };
  useEffect(() => { if (open) void reload(); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const doRecover = async (item: PendingItem) => {
    try {
      const r = await recoverPending(ctx.companyId, item);
      if (!r.lines.length) { show(`No se encontraron artículos de ${item.folio} en el catálogo de esta sucursal.`, 'warn'); return; }
      await load(ctx.companyId, r.customerId, r.lines);
      if (item.source === 'local') await removeLocalPending(ctx.companyId, item.folio);
      onChanged();
      onClose();
      show(`Venta pendiente ${item.folio} recuperada.`);
      if (r.missing) show(`${r.missing} ${r.missing === 1 ? 'artículo no está' : 'artículos no están'} en el catálogo local y se omitieron.`, 'warn');
      if (r.customerMissing) show('El cliente de la venta no está en el catálogo local: se usó Público en general.', 'warn');
    } catch {
      show(`No se pudieron traer los artículos de ${item.folio}. Revisa la conexión e intenta de nuevo.`, 'warn');
    }
  };
  const doDelete = async (item: PendingItem) => {
    await removeLocalPending(ctx.companyId, item.folio);
    await reload();
    onChanged();
    show(`Venta pendiente ${item.folio} eliminada.`);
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
        {offline && <div className="callout"><Icon name="i-info" /><p>Sin conexión con el servidor: solo se muestran las pendientes guardadas en este equipo.</p></div>}
        <div className="pending-list">
          {list.map((p) => (
            <div key={p.key} className="pending-item">
              <div className="pending-item-top">
                <strong>{p.folio}</strong>
                <span>
                  {p.source === 'local' && <span className="tag muted">Local, sin enviar</span>}
                  <span className="tag muted">{pendingStamp(p.createdAt)}</span>
                </span>
              </div>
              <div className="pending-item-main">
                <span>{p.customerName}{p.itemCount > 0 && `, ${p.itemCount} ${p.itemCount === 1 ? 'artículo' : 'artículos'}`}</span>
                <strong>{formatMoney(p.total)}</strong>
              </div>
              <div className="pending-item-foot">
                <span>{p.cashier ? `Guardada por ${p.cashier}` : 'Guardada en esta sucursal'}</span>
                <span className="pending-item-actions">
                  {p.source === 'local' && (
                    <button className="pending-delete" aria-label={`Eliminar ${p.folio}`} onClick={() => setConfirm({ kind: 'delete', item: p })}><Icon name="i-trash" /></button>
                  )}
                  <button className="pending-recover" onClick={() => (lines.length ? setConfirm({ kind: 'recover', item: p }) : void doRecover(p))}>Recuperar</button>
                </span>
              </div>
            </div>
          ))}
          {!loading && list.length === 0 && (
            <div className="pending-empty">No hay ventas pendientes en esta sucursal. Guarda una venta con F3 para recuperarla después.</div>
          )}
          {loading && list.length === 0 && <div className="pending-empty">Consultando ventas pendientes…</div>}
        </div>
        <div className="callout"><Icon name="i-info" /><p>Una venta pendiente no reserva inventario. Se puede recuperar y cobrar desde cualquier terminal de la sucursal.</p></div>
      </Modal>
      <Confirm
        open={confirm !== null} onClose={() => setConfirm(null)}
        title={confirm?.kind === 'delete' ? 'Eliminar venta pendiente' : 'Recuperar venta pendiente'}
        message={confirm?.kind === 'delete'
          ? `${confirm.item.folio} se eliminará de forma definitiva. El inventario no se modificó al guardarla.`
          : `El ticket en curso tiene ${cartCount(lines)} artículos. Al recuperar ${confirm?.item.folio} se reemplazará ese contenido.`}
        confirmLabel={confirm?.kind === 'delete' ? `Eliminar ${confirm.item.folio}` : `Recuperar ${confirm?.item.folio}`}
        onConfirm={() => confirm && (confirm.kind === 'delete' ? void doDelete(confirm.item) : void doRecover(confirm.item))}
      />
    </>
  );
}
