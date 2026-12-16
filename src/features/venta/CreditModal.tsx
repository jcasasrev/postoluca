import { useEffect, useState } from 'react';
import { sellOnCredit, termDays } from '../../data/creditService';
import { printer } from '../../data/printer';
import { printableFolio } from '../../data/saleFolio';
import { repos } from '../../data/repositories';
import { priceListLabel } from '../../domain/customerPricing';
import { creditTicket } from './creditTickets';
import type { Customer } from '../../data/types';
import { can } from '../../domain/permissions';
import { formatMoney } from '../../domain/money';
import { useCart } from '../../stores/cart';
import { useSession } from '../../stores/session';
import { useShift } from '../../stores/shift';
import { useToast } from '../../stores/ui';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { useGuard } from '../../ui/useGuard';
import { useCartTotals } from './useCartTotals';
import { useSaleContext } from './useSaleContext';

const DENIAL: Record<string, string> = {
  no_credit: 'Este cliente no tiene crédito autorizado. Selecciona un cliente con crédito.',
  limit: 'La venta excede el límite de crédito del cliente.',
  overdue: 'El cliente tiene saldos vencidos y su crédito está bloqueado por mora.',
  blocked: 'El crédito del cliente está bloqueado.',
  shift_closed: 'Abre un turno para registrar ventas.', empty: 'El ticket está vacío.', stock: 'Stock insuficiente.'
};

export function CreditModal({ open, onClose, onPickCustomer, onDone }: { open: boolean; onClose(): void; onPickCustomer(): void; onDone(): void }) {
  const ctx = useSaleContext();
  const authorize = useSession((s) => s.authorize);
  const show = useToast((s) => s.show);
  const { lines, customerId, clear } = useCart();
  const [customer, setCustomer] = useState<Customer | undefined>();
  const [denied, setDenied] = useState<string | null>(null);
  const [pin, setPin] = useState('');
  const { total } = useCartTotals();

  useEffect(() => {
    if (open) { setDenied(null); setPin(''); void repos.customer.byId(ctx.companyId, customerId).then(setCustomer); }
  }, [open, ctx.companyId, customerId]);

  const hasCredit = !!customer?.creditLimit;
  const available = hasCredit ? customer!.creditLimit! - customer!.balance : 0;
  const due = new Date(Date.now() + termDays(customer?.terms ?? '') * 86400000);
  const noPermission = !can(ctx.user.role, 'sell_on_credit');
  const needsPin = noPermission || denied === 'limit' || denied === 'overdue';

  const [confirm, confirming] = useGuard(async () => {
    // Cada nota reconsulta al cliente: si su lista de precio cambió, se reprecia y se pide confirmar de nuevo.
    if (customerId !== 'public' && await useCart.getState().syncPricing(ctx.companyId, true)) {
      show('Los precios del cliente cambiaron. Revisa el total y confirma de nuevo.', 'warn');
      return;
    }
    const pinOk = pin ? authorize(pin) : false;
    if (needsPin && !pinOk && (noPermission || (denied && !can(ctx.user.role, denied === 'limit' ? 'exceed_credit' : 'unlock_credit')))) {
      setDenied(denied ?? 'limit');
      show('Se requiere el PIN de un supervisor para esta venta a crédito.', 'warn');
      return;
    }
    const authorized = pinOk || (denied === 'limit' && can(ctx.user.role, 'exceed_credit')) || (denied === 'overdue' && can(ctx.user.role, 'unlock_credit'));
    const r = await sellOnCredit({
      companyId: ctx.companyId, branch: ctx.branchKey, cashier: ctx.user.name, cashierCode: ctx.user.username, customerId, lines,
      authorizedExcess: authorized, authorizedUnlock: authorized, allowNoStock: ctx.allowNoStock
    });
    if (!r.ok) { setDenied(r.reason); return; }
    const listName = priceListLabel(useCart.getState().pricing).replace(/^Taller −/, 'taller ') || undefined;
    const { folio } = await printableFolio(ctx.companyId, r.sale.id); // nudo del servidor (o folio local si no responde)
    const print = await printer.print(creditTicket(ctx, r.sale, r.customer.balance, listName, folio)); // sin efectivo: no abre el cajón
    await useShift.getState().load(ctx.companyId);
    clear();
    show(`Venta ${folio} a crédito guardada para ${r.customer.name}. ${print.ok ? 'Ticket impreso.' : print.queued ? 'Ticket en cola de impresión.' : `No se pudo imprimir: ${print.error ?? 'error'}`}`, print.ok ? undefined : 'warn');
    onDone();
    onClose();
  });

  return (
    <Modal
      open={open} onClose={onClose} title="Venta a crédito" sub="Cargo a la cuenta del cliente" className="credit-modal"
      footer={<>
        <button className="btn btn-outline" onClick={onClose}>Cancelar</button>
        {customerId === 'public' || !hasCredit
          ? <button className="btn btn-primary" onClick={() => { onClose(); onPickCustomer(); }}>Elegir cliente</button>
          : <button className="btn btn-primary" id="confirmCredit" disabled={confirming} onClick={confirm}>Guardar venta a crédito</button>}
      </>}
    >
      <div className="credit-customer">
        <strong>{customer?.name ?? 'Público en general'}</strong>
        <span>{customer?.rfc || 'Sin RFC'} · {customer?.terms}</span>
      </div>
      <div className="pay-amount"><span>Total a crédito</span><strong>{formatMoney(total)}</strong></div>
      <div className="credit-metrics">
        <div><span>Crédito disponible</span><strong>{formatMoney(available)}</strong></div>
        <div><span>Saldo después de la venta</span><strong>{formatMoney(Math.max(0, available - total))}</strong></div>
        <div><span>Vencimiento</span><strong>{new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(due)}</strong></div>
      </div>
      {(customerId === 'public' || !hasCredit) && <div className="callout" role="alert"><Icon name="i-alert" /><p>{DENIAL.no_credit}</p></div>}
      {denied && denied !== 'no_credit' && <div className="callout" role="alert"><Icon name="i-alert" /><p>{DENIAL[denied] ?? 'No se pudo registrar la venta.'}</p></div>}
      {hasCredit && needsPin && (
        <label className="field"><span>PIN de supervisor</span>
          <input className="text-input pin-input" id="creditPin" type="password" inputMode="numeric" maxLength={4} placeholder="••••" autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value)} />
        </label>
      )}
      <div className="callout"><Icon name="i-info" /><p>La venta se asienta como cuenta por cobrar y no entra a la caja. El CFDI se emite desde Facturación con los datos fiscales del cliente.</p></div>
    </Modal>
  );
}
