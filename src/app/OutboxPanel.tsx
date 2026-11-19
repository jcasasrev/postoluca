import { useCallback, useEffect, useState } from 'react';
import { db, type OutboxRow } from '../data/db';
import { retry } from '../data/outbox';
import { cancelRejectedSale } from '../data/saleService';
import { clearProductIndex } from '../data/repositories/product.repo';
import { useCompany } from '../stores/company';
import { useSession } from '../stores/session';
import { useShift } from '../stores/shift';
import { Modal } from '../ui/Modal';
import { useConnection } from '../stores/connection';
import { useToast, useUi } from '../stores/ui';
import { Icon } from '../ui/Icon';
import { SidePanel } from '../ui/SidePanel';
import { syncNow } from './sync';

const TYPE: Record<OutboxRow['type'], string> = {
  sale: 'Venta', return: 'Devolución', payment: 'Pago', cash: 'Caja', invoice: 'Factura', transfer: 'Traslado',
  shift: 'Turno', inventory: 'Inventario', intercompany: 'Intercompany'
};
const STATUS = { pending: { label: 'En cola', cls: 'warn' }, rejected: { label: 'Rechazada', cls: 'danger' }, done: { label: 'Enviada', cls: 'ok' } } as const;
const timeFmt = new Intl.DateTimeFormat('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false });

export function OutboxPanel() {
  const open = useUi((s) => s.outboxOpen);
  const setOpen = useUi((s) => s.setOutboxOpen);
  const companyId = useCompany((s) => s.companyId);
  const { online, pending } = useConnection();
  const show = useToast((s) => s.show);
  const authorize = useSession((s) => s.authorize);
  const [rows, setRows] = useState<OutboxRow[]>([]);
  const [cancelling, setCancelling] = useState<OutboxRow | null>(null);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState('');

  const load = useCallback(async () => {
    const all = await db.outbox.where('companyId').equals(companyId).toArray().catch(async () => (await db.outbox.toArray()).filter((r) => r.companyId === companyId));
    setRows(all.filter((r) => r.status === 'pending' || r.status === 'rejected').sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
  }, [companyId]);
  useEffect(() => { if (open) void load(); }, [open, load, pending]);

  const fixAndRetry = async (row: OutboxRow) => {
    if (row.rejection?.code === 'STOCK') clearProductIndex(); // refresca existencias en caché antes de reintentar
    await retry(row.id);
    await load();
    show(`${TYPE[row.type]} devuelta a la cola para reintentar.`);
  };

  const cancelTicket = async () => {
    if (!cancelling) return;
    if (!authorize(pin)) { setPinError('PIN de gerente incorrecto.'); return; }
    const r = await cancelRejectedSale(cancelling.id, 'Gerente');
    if (!r.ok) { setPinError('No se pudo cancelar el ticket.'); return; }
    show('Ticket cancelado: inventario y turno revertidos.');
    setCancelling(null); setPin(''); setPinError('');
    await useShift.getState().load(companyId);
    await useConnection.getState().refreshPending();
    await load();
  };

  return (
    <>
    <SidePanel
      open={open} onClose={() => setOpen(false)} title="Sincronización" sub={online ? 'En línea' : 'Sin conexión: las operaciones se guardan en este equipo'}
      footer={<>
        <button className="btn btn-outline" onClick={() => setOpen(false)}>Cerrar</button>
        <button className="btn btn-primary" id="syncPanelBtn" disabled={!online || rows.length === 0} onClick={async () => { await syncNow(); await load(); }}>Sincronizar ahora</button>
      </>}
    >
      <div className="stat-band">
        <div className="stat"><span className="stat-label">En cola</span><strong className="stat-value" id="outboxPending">{rows.filter((r) => r.status === 'pending').length}</strong></div>
        <div className="stat"><span className="stat-label">Rechazadas</span><strong className="stat-value" id="outboxRejected">{rows.filter((r) => r.status === 'rejected').length}</strong></div>
      </div>
      <div className="transfer-list" id="outboxList">
        {rows.map((r) => (
          <div key={r.id} className="pending-item" data-outbox={r.id}>
            <div className="pending-item-top"><strong>{TYPE[r.type]}</strong><span className={'tag ' + STATUS[r.status as 'pending' | 'rejected'].cls}>{STATUS[r.status as 'pending' | 'rejected'].label}</span></div>
            <div className="pending-item-main"><span>{((r.payload as { saleId?: string; returnId?: string })?.saleId ?? (r.payload as { returnId?: string })?.returnId) ?? r.idempotencyKey.slice(0, 18)}</span><span>{timeFmt.format(new Date(r.createdAt))}</span></div>
            {r.status === 'pending' && r.lastError && <div className="pending-item-main"><span title={r.lastError}>Reintento {r.attempts ?? 1}: {r.lastError.slice(0, 60)}</span></div>}
            {r.status === 'rejected' && r.rejection && (
              <>
                <div className="callout" role="alert"><Icon name="i-alert" /><p><strong>{r.rejection.message}</strong><br />{r.rejection.action}</p></div>
                <div className="pending-item-foot"><span>La operación se conserva hasta resolverla.</span>
                  <span className="pending-item-actions">
                    {r.type === 'sale' && <button className="pending-delete" style={{ width: 'auto', padding: '0 8px' }} onClick={() => { setPin(''); setPinError(''); setCancelling(r); }}>Cancelar ticket</button>}
                    <button className="pending-recover" onClick={() => fixAndRetry(r)}>{r.rejection.code === 'STOCK' ? 'Refrescar y reintentar' : 'Reintentar'}</button>
                  </span></div>
              </>
            )}
          </div>
        ))}
        {rows.length === 0 && <div className="pending-empty">Todo está sincronizado. No hay operaciones pendientes.</div>}
      </div>
    </SidePanel>
    <Modal
      open={cancelling !== null} onClose={() => setCancelling(null)} title="Cancelar ticket rechazado" sub="Se revierte el inventario y el turno; la operación queda resuelta."
      footer={<>
        <button className="btn btn-outline" onClick={() => setCancelling(null)}>Volver</button>
        <button className="btn btn-primary" id="confirmCancelTicket" onClick={cancelTicket}>Cancelar ticket</button>
      </>}
    >
      <label className="field"><span>PIN de gerente</span>
        <input className="text-input pin-input" id="cancelTicketPin" type="password" inputMode="numeric" maxLength={4} placeholder="••••" autoComplete="off" value={pin} onChange={(e) => { setPin(e.target.value); setPinError(''); }} />
      </label>
      {pinError && <p className="login-message" role="alert">{pinError}</p>}
    </Modal>
    </>
  );
}
