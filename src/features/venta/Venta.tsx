import { useCallback, useEffect, useState } from 'react';
import { countPending } from '../../data/pendingSales';
import { useCart } from '../../stores/cart';
import { useToast } from '../../stores/ui';
import { formatMoney } from '../../domain/money';
import { Icon } from '../../ui/Icon';
import { useCartTotals } from './useCartTotals';
import { Catalog } from './Catalog';
import { PayModal } from './PayModal';
import { CreditModal } from './CreditModal';
import { CustomerModal } from './CustomerModal';
import { LayawayModal } from './LayawayModal';
import { PendingModal } from './PendingModal';
import { SendToCajaModal } from './SendToCajaModal';
import { COBRAR_VISIBLE } from './saleMode';
import { TicketRail, type TicketActions } from './TicketRail';
import { useSaleContext } from './useSaleContext';

export function Venta() {
  const ctx = useSaleContext();
  const show = useToast((s) => s.show);
  const { lines, park, clear } = useCart();
  const [modal, setModal] = useState<'customer' | 'pending' | 'pay' | 'caja' | 'credit' | 'layaway' | null>(null);
  const [folioKey, setFolioKey] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [ticketOpen, setTicketOpen] = useState(false);
  const { total } = useCartTotals();
  const pieces = lines.reduce((s, l) => s + l.qty, 0);

  const refreshPending = useCallback(async () => {
    setPendingCount(await countPending(ctx.companyId, ctx.branchKey));
  }, [ctx.companyId, ctx.branchKey]);
  useEffect(() => { void refreshPending(); }, [refreshPending]);

  const parkSale = useCallback(async () => {
    try {
      const id = await park(ctx.companyId, ctx.branchKey);
      if (id) { show(`Venta guardada como ${id}. Puedes recuperarla desde Ventas pendientes.`); void refreshPending(); }
      else show('No hay artículos que guardar.', 'warn');
    } catch (e) {
      const detail = (e as { detail?: string } | null)?.detail;
      show(`El servidor no aceptó la venta pendiente${detail ? `: ${detail}` : ''}. El ticket sigue abierto.`, 'warn');
    }
  }, [park, ctx.companyId, ctx.branchKey, show, refreshPending]);

  const newSale = useCallback(() => { clear(); setFolioKey((k) => k + 1); setTicketOpen(false); }, [clear]);

  const actions: TicketActions = {
    onPay: () => setModal('pay'),
    onSendToCaja: () => setModal('caja'),
    onLayaway: () => setModal('layaway'),
    onCredit: () => setModal('credit'),
    onPark: parkSale,
    onNewSale: newSale,
    onCustomer: () => setModal('customer'),
    onPending: () => setModal('pending')
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).tagName === 'INPUT';
      if (e.key === '/' && !typing) { e.preventDefault(); setFolioKey((k) => k + 0); document.getElementById('productSearch')?.focus(); }
      if (e.key === 'F2') { e.preventDefault(); if (lines.length) (COBRAR_VISIBLE ? actions.onPay : actions.onSendToCaja)(); }
      if (e.key === 'F3') { e.preventDefault(); void parkSale(); }
      if (e.key === 'F4') { e.preventDefault(); newSale(); }
      if (e.key === 'Escape' && ticketOpen && !document.querySelector('.modal-layer.is-open')) setTicketOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  return (
    <div className="sale-layout">
      <Catalog focusSignal={folioKey} />
      <TicketRail actions={actions} folioKey={folioKey} pendingCount={pendingCount} open={ticketOpen} onClose={() => setTicketOpen(false)} />
      {/* Pantallas chicas: barra fija con lo vendido y el total; abre el ticket o cobra directo. */}
      <div className={'sale-bar' + (ticketOpen ? ' is-hidden' : '')}>
        <button className="sale-bar-summary" onClick={() => setTicketOpen(true)} aria-label={`Ver ticket: ${pieces} ${pieces === 1 ? 'pieza' : 'piezas'}, total ${formatMoney(total)}`}>
          <span className="sale-bar-icon"><Icon name="i-receipt" />{pieces > 0 && <b className="sale-bar-count">{pieces}</b>}</span>
          <span className="sale-bar-text">
            <span className="sale-bar-label">{pieces > 0 ? 'Ver ticket' : 'Ticket vacío'}</span>
            <strong className="sale-bar-total">{formatMoney(total)}</strong>
          </span>
        </button>
        {COBRAR_VISIBLE
          ? <button className="sale-bar-pay" disabled={lines.length === 0 || total <= 0} onClick={actions.onPay}>Cobrar</button>
          : <button className="sale-bar-pay" disabled={lines.length === 0 || total <= 0} onClick={actions.onSendToCaja}>Enviar a caja</button>}
      </div>
      <CustomerModal open={modal === 'customer'} onClose={() => setModal(null)} />
      <CreditModal open={modal === 'credit'} onClose={() => setModal(null)} onPickCustomer={() => setModal('customer')} onDone={() => setFolioKey((k) => k + 1)} />
      <LayawayModal open={modal === 'layaway'} onClose={() => setModal(null)} onPickCustomer={() => setModal('customer')} onDone={() => setFolioKey((k) => k + 1)} />
      <PayModal open={modal === 'pay'} onClose={() => setModal(null)} onDone={() => { setFolioKey((k) => k + 1); setTicketOpen(false); }} />
      <SendToCajaModal open={modal === 'caja'} onClose={() => setModal(null)} onDone={() => { setFolioKey((k) => k + 1); setTicketOpen(false); }} />
      <PendingModal open={modal === 'pending'} onClose={() => setModal(null)} onChanged={() => { void refreshPending(); setFolioKey((k) => k + 1); }} onNewSale={newSale} />
    </div>
  );
}
