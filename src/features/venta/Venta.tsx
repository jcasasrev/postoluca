import { useCallback, useEffect, useState } from 'react';
import { countPending } from '../../data/pendingSales';
import { useCart } from '../../stores/cart';
import { useToast } from '../../stores/ui';
import { Catalog } from './Catalog';
import { PayModal } from './PayModal';
import { CreditModal } from './CreditModal';
import { CustomerModal } from './CustomerModal';
import { LayawayModal } from './LayawayModal';
import { PendingModal } from './PendingModal';
import { TicketRail, type TicketActions } from './TicketRail';
import { useSaleContext } from './useSaleContext';

export function Venta() {
  const ctx = useSaleContext();
  const show = useToast((s) => s.show);
  const { lines, park, clear } = useCart();
  const [modal, setModal] = useState<'customer' | 'pending' | 'pay' | 'credit' | 'layaway' | null>(null);
  const [folioKey, setFolioKey] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);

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

  const newSale = useCallback(() => { clear(); setFolioKey((k) => k + 1); }, [clear]);

  const actions: TicketActions = {
    onPay: () => setModal('pay'),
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
      if (e.key === 'F2') { e.preventDefault(); if (lines.length) actions.onPay(); }
      if (e.key === 'F3') { e.preventDefault(); void parkSale(); }
      if (e.key === 'F4') { e.preventDefault(); newSale(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  return (
    <div className="sale-layout">
      <Catalog focusSignal={folioKey} />
      <TicketRail actions={actions} folioKey={folioKey} pendingCount={pendingCount} />
      <CustomerModal open={modal === 'customer'} onClose={() => setModal(null)} />
      <CreditModal open={modal === 'credit'} onClose={() => setModal(null)} onPickCustomer={() => setModal('customer')} onDone={() => setFolioKey((k) => k + 1)} />
      <LayawayModal open={modal === 'layaway'} onClose={() => setModal(null)} onPickCustomer={() => setModal('customer')} onDone={() => setFolioKey((k) => k + 1)} />
      <PayModal open={modal === 'pay'} onClose={() => setModal(null)} onDone={() => setFolioKey((k) => k + 1)} />
      <PendingModal open={modal === 'pending'} onClose={() => setModal(null)} onChanged={() => { void refreshPending(); setFolioKey((k) => k + 1); }} onNewSale={newSale} />
    </div>
  );
}
