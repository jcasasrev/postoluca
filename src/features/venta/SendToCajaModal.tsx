import { useEffect, useState } from 'react';
import { usePrinter } from '../../stores/printerStatus';
import { printer } from '../../data/printer';
import { repos } from '../../data/repositories';
import { printableFolio } from '../../data/saleFolio';
import { sendSaleToCaja } from '../../data/saleService';
import type { Sale } from '../../data/types';
import { formatMoney } from '../../domain/money';
import { renderTicket } from '../../domain/ticket';
import { priceListLabel } from '../../domain/customerPricing';
import { useCart } from '../../stores/cart';
import { useConnection } from '../../stores/connection';
import { useShift } from '../../stores/shift';
import { useToast } from '../../stores/ui';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { useCartTotals } from './useCartTotals';
import { useSaleContext } from './useSaleContext';

interface Done { sale: Sale; folio: string; ticket: string[]; print: { ok: boolean; queued: boolean; error?: string }; online: boolean }

/**
 * «Enviar a caja»: registra la venta sin pago (CONTADO, pago pendiente) con el nombre de quien compra.
 * Ocupa el lugar de Cobrar mientras `VITE_COBRAR_VISIBLE` no sea `true`; no abre el cajón.
 */
export function SendToCajaModal({ open, onClose, onDone }: { open: boolean; onClose(): void; onDone(): void }) {
  const ctx = useSaleContext();
  const show = useToast((s) => s.show);
  const online = useConnection((s) => s.online);
  const { lines, customerId, clear } = useCart();
  const [name, setName] = useState('');
  const [done, setDone] = useState<Done | null>(null);
  const [busy, setBusy] = useState(false);
  const { total } = useCartTotals();

  // Con cliente identificado se propone su nombre; con público en general se escribe.
  useEffect(() => {
    if (!open) return;
    setName(''); setDone(null);
    if (customerId === 'public') return;
    let live = true;
    void repos.customer.byId(ctx.companyId, customerId).then((c) => { if (live && c) setName((n) => n || c.name); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const confirm = async () => {
    if (!name.trim() || busy) return;
    // Igual que al cobrar: si la lista de precio del cliente cambió, se reprecia y se pide confirmar de nuevo.
    if (customerId !== 'public' && await useCart.getState().syncPricing(ctx.companyId, true)) {
      show('Los precios del cliente cambiaron. Revisa el total y confirma de nuevo.', 'warn');
      return;
    }
    setBusy(true);
    const r = await sendSaleToCaja({
      companyId: ctx.companyId, branch: ctx.branchKey, cashier: ctx.user.name, cashierCode: ctx.user.username, customerId, lines,
      observation: name, allowNoStock: ctx.allowNoStock
    });
    if (!r.ok) {
      setBusy(false);
      const msg = r.reason === 'stock' ? 'Stock insuficiente: refresca el inventario y ajusta el ticket.'
        : r.reason === 'shift_closed' ? 'Abre un turno para registrar ventas.'
        : r.reason === 'payment' ? r.error : 'El ticket está vacío.';
      show(msg, 'warn');
      return;
    }
    // El ticket lleva el nudo que asigna el servidor al grabar la venta (o el folio local si no hay respuesta).
    const { folio } = await printableFolio(ctx.companyId, r.sale.id);
    setBusy(false);
    const ticket = renderTicket({
      legalName: ctx.company.legal, rfc: ctx.company.rfc, branchName: ctx.branch?.name ?? '', register: ctx.branch?.register ?? '',
      cashier: ctx.user.name, folio, date: new Date(r.sale.createdAt), customerName: r.sale.customerName,
      lines: r.sale.lines.map((l) => ({ name: l.name, qty: l.qty, unitPrice: l.price, discount: l.discount, listPrice: l.listPrice })),
      priceListName: priceListLabel(useCart.getState().pricing).replace(/^Taller −/, 'taller ') || undefined,
      payments: [], change: 0, kind: 'caja', observation: r.sale.observation
    }, usePrinter.getState().columns);
    const print = await printer.print(ticket); // sin dinero de por medio: nunca abre el cajón
    await useShift.getState().load(ctx.companyId);
    clear();
    setDone({ sale: r.sale, folio, ticket, print, online });
    onDone();
  };

  const reprint = async () => {
    if (!done) return;
    setDone({ ...done, print: await printer.print(done.ticket) });
  };

  return (
    <Modal open={open} onClose={onClose} title={done ? 'Venta enviada a caja' : 'Enviar a caja'} sub={done ? undefined : `${ctx.branch?.register}, turno ${ctx.shift?.number}`} className="pay-modal">
      {!done ? (
        <div>
          <div className="pay-amount"><span>Total de la venta</span><strong>{formatMoney(total)}</strong></div>
          <div className="pay-panel">
            <label className="field"><span>Nombre de quien compra</span>
              <input
                className="text-input" id="cajaCustomer" maxLength={60} placeholder="Nombre de quien compra" autoComplete="off" autoFocus
                value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void confirm(); }}
              />
            </label>
            <p className="inline-note"><Icon name="i-info" />La venta se registra sin pago. El cliente paga en caja con el ticket impreso.</p>
          </div>
          <p className="pay-footnote">Ticket térmico de 75 mm. La factura se emite por separado desde Facturación.</p>
          <footer className="modal-actions">
            <button className="btn btn-outline" onClick={onClose}>Cancelar</button>
            <button className="btn btn-primary btn-lg" id="confirmSendCaja" disabled={!name.trim() || busy} onClick={() => void confirm()}>{busy ? 'Grabando…' : 'Enviar a caja'}</button>
          </footer>
        </div>
      ) : (
        <div className="success-view">
          <span className="success-mark"><Icon name="i-check" /></span>
          <h3>Venta enviada a caja</h3>
          <p className="success-sub">Ticket {done.folio} guardado en {ctx.branch?.register}.</p>
          <strong className="success-amount">{formatMoney(done.sale.total)}</strong>
          <div className="success-rows">
            <div><span>Quien compra</span><strong id="cajaSuccessCustomer">{done.sale.observation}</strong></div>
            <div><span>Pago</span><strong>Pendiente en caja</strong></div>
            <div><span>Impresión</span><strong id="cajaPrintStatus">{done.print.ok ? 'Ticket enviado a la impresora' : done.print.queued ? 'Impresora no disponible: trabajo en cola' : `No se pudo imprimir: ${done.print.error ?? 'error desconocido'}`}</strong></div>
            <div><span>Sincronización</span><strong>{done.online ? 'En línea' : 'En cola (sin conexión)'}</strong></div>
          </div>
          <pre className="ticket-preview" aria-label="Vista previa del ticket">{done.ticket.join('\n')}</pre>
          <div className="modal-actions">
            <button className="btn btn-outline" onClick={() => void reprint()}>Reimprimir ticket</button>
            <button className="btn btn-primary" id="cajaNewSaleBtn" onClick={onClose}>Nueva venta</button>
          </div>
        </div>
      )}
    </Modal>
  );
}
