import { useEffect, useMemo, useState } from 'react';
import { usePrinter } from '../../stores/printerStatus';
import { printer } from '../../data/printer';
import { listCredits } from '../../data/credits';
import { printableFolio } from '../../data/saleFolio';
import { completeSale } from '../../data/saleService';
import type { ReturnDoc, Sale } from '../../data/types';
import { formatMoney, toCents } from '../../domain/money';
import { BANKS, validatePayment, type Tender } from '../../domain/payment';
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

type Method = 'cash' | 'card' | 'transfer' | 'mixed' | 'voucher';
const TABS: Array<{ key: Method; icon: string; label: string }> = [
  { key: 'cash', icon: 'i-cash', label: 'Efectivo' }, { key: 'card', icon: 'i-card', label: 'Tarjeta' },
  { key: 'transfer', icon: 'i-bank', label: 'Transferencia' }, { key: 'mixed', icon: 'i-mix', label: 'Mixto' },
  { key: 'voucher', icon: 'i-check', label: 'Saldo a favor' }
];

interface Done { sale: Sale; folio: string; change: number; ticket: string[]; print: { ok: boolean; queued: boolean; error?: string }; online: boolean }

export function PayModal({ open, onClose, onDone }: { open: boolean; onClose(): void; onDone(): void }) {
  const ctx = useSaleContext();
  const show = useToast((s) => s.show);
  const online = useConnection((s) => s.online);
  const { lines, customerId, clear } = useCart();
  const [method, setMethod] = useState<Method>('cash');
  const [cash, setCash] = useState('');
  const [mixCash, setMixCash] = useState('');
  const [mixCard, setMixCard] = useState('');
  const [reference, setReference] = useState('');
  const [bank, setBank] = useState('');
  const [credits, setCredits] = useState<ReturnDoc[]>([]);
  const [voucherId, setVoucherId] = useState('');
  const [restMethod, setRestMethod] = useState<'cash' | 'card' | 'transfer'>('cash');
  const [done, setDone] = useState<Done | null>(null);
  const [busy, setBusy] = useState(false);
  const { total } = useCartTotals();

  useEffect(() => {
    if (open) { setMethod('cash'); setCash(''); setMixCash(''); setMixCard(''); setReference(''); setBank(''); setDone(null); setVoucherId(''); setRestMethod('cash'); }
  }, [open]);
  // Saldo a favor de devoluciones del mismo cliente (solo clientes identificados).
  useEffect(() => {
    if (!open) return;
    let live = true;
    void listCredits(ctx.companyId, customerId).then((c) => { if (live) { setCredits(c); setVoucherId(c[0]?.id ?? ''); } });
    return () => { live = false; };
  }, [open, customerId, ctx.companyId]);
  const voucher = credits.find((c) => c.id === voucherId);
  const applied = Math.min(voucher?.credit?.remaining ?? 0, total);
  const rest = total - applied;

  const tenders: Tender[] = useMemo(() => {
    const ref = reference.trim() || undefined;
    if (method === 'voucher') {
      const v: Tender[] = [{ method: 'voucher', amount: applied, voucherId: voucherId || undefined }];
      if (rest > 0) v.push(restMethod === 'cash' ? { method: 'cash', amount: toCents(cash) } : restMethod === 'card' ? { method: 'card', amount: rest, bank: bank || undefined, reference: ref } : { method: 'transfer', amount: rest, reference: ref });
      return v;
    }
    if (method === 'cash') return [{ method: 'cash', amount: toCents(cash) }];
    if (method === 'mixed') return [{ method: 'cash', amount: toCents(mixCash) }, { method: 'card', amount: toCents(mixCard), bank: bank || undefined, reference: ref }];
    if (method === 'card') return [{ method, amount: total, bank: bank || undefined, reference: ref }];
    return [{ method, amount: total, reference: ref }];
  }, [method, cash, mixCash, mixCard, total, bank, reference, voucherId, applied, rest, restMethod]);
  const check = validatePayment(total, tenders);
  const typed = method === 'cash' || (method === 'voucher' && restMethod === 'cash') ? toCents(cash) > 0 : method === 'mixed' ? toCents(mixCash) + toCents(mixCard) > 0 : false;

  const confirm = async () => {
    // Cada nota reconsulta al cliente: si su lista de precio cambió, se reprecia y se pide confirmar de nuevo.
    if (customerId !== 'public' && await useCart.getState().syncPricing(ctx.companyId, true)) {
      show('Los precios del cliente cambiaron. Revisa el total y confirma de nuevo.', 'warn');
      return;
    }
    setBusy(true);
    const r = await completeSale({
      companyId: ctx.companyId, branch: ctx.branchKey, cashier: ctx.user.name, cashierCode: ctx.user.username, customerId, lines,
      payments: tenders, allowNoStock: ctx.allowNoStock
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
      lines: r.sale.lines.map((l) => ({ name: l.name, qty: l.qty, unitPrice: l.price, discount: l.discount, listPrice: l.listPrice })), priceListName: priceListLabel(useCart.getState().pricing).replace(/^Taller −/, 'taller ') || undefined, payments: r.sale.payments ?? [], change: r.change
    }, usePrinter.getState().columns);
    const print = await printer.print(ticket, { openDrawer: (r.sale.payments ?? []).some((p) => p.method === 'cash' && p.amount > 0) });
    await useShift.getState().load(ctx.companyId);
    clear();
    setDone({ sale: r.sale, folio, change: r.change, ticket, print, online });
    onDone();
  };

  const reprint = async () => {
    if (!done) return;
    const p = await printer.print(done.ticket);
    setDone({ ...done, print: p });
  };

  const finish = () => { onClose(); };

  return (
    <Modal open={open} onClose={finish} title={done ? 'Venta cobrada' : 'Cobrar venta'} sub={done ? undefined : `${ctx.branch?.register}, turno ${ctx.shift?.number}`} className="pay-modal">
      {!done ? (
        <div>
          <div className="pay-amount"><span>Total a cobrar</span><strong>{formatMoney(total)}</strong></div>
          <div className="method-tabs" role="tablist" aria-label="Forma de pago">
            {TABS.filter((t) => t.key !== 'voucher' || credits.length > 0).map((t) => (
              <button key={t.key} className={'method' + (method === t.key ? ' is-active' : '')} role="tab" aria-selected={method === t.key} onClick={() => setMethod(t.key)}>
                <Icon name={t.icon} />{t.label}
              </button>
            ))}
          </div>

          {method === 'cash' && (
            <div className="pay-panel">
              <label className="field"><span>Efectivo recibido</span>
                <span className="money-input"><span>$</span>
                  <input id="cashReceived" type="number" min="0" step="0.01" inputMode="decimal" placeholder="0.00" value={cash} autoFocus onChange={(e) => setCash(e.target.value)} />
                </span>
              </label>
              <div className="quick-cash">
                {Array.from(new Set([total, Math.ceil(total / 10000) * 10000, Math.ceil(total / 100000) * 100000])).map((a, i) => (
                  <button key={a} onClick={() => setCash((a / 100).toFixed(2))}>{i === 0 ? 'Exacto' : formatMoney(a)}</button>
                ))}
              </div>
              <div className={'change-row' + (typed && !check.ok ? ' is-short' : '')}>
                <span>Cambio</span><strong id="changeDue">{!typed ? formatMoney(0) : check.ok ? formatMoney(check.change) : check.error?.replace(' para cubrir el total.', '')}</strong>
              </div>
              <p className="inline-note"><Icon name="i-info" />El cajón se abre al confirmar el cobro en efectivo.</p>
            </div>
          )}
          {method === 'card' && (
            <div className="pay-panel">
              <label className="field"><span>Institución bancaria</span>
                <select className="text-input" id="cardBank" value={bank} onChange={(e) => setBank(e.target.value)}>
                  <option value="">Selecciona…</option>
                  {BANKS.map((b) => <option key={b} value={b}>{b}</option>)}
                </select>
              </label>
              <label className="field"><span>Referencia de la terminal</span>
                <input className="text-input" placeholder="Folio o autorización" autoComplete="off" value={reference} onChange={(e) => setReference(e.target.value)} />
              </label>
              <p className="inline-note"><Icon name="i-card" />Terminal externa. Se registra la referencia; no se integra el cobro con tarjeta.</p>
            </div>
          )}
          {method === 'transfer' && (
            <div className="pay-panel">
              <label className="field"><span>Referencia bancaria</span>
                <input className="text-input" placeholder="Clave de rastreo o folio" autoComplete="off" value={reference} onChange={(e) => setReference(e.target.value)} />
              </label>
              <p className="inline-note"><Icon name="i-bank" />La transferencia debe estar confirmada antes de cerrar la venta.</p>
            </div>
          )}
          {method === 'mixed' && (
            <div className="pay-panel">
              <div className="field-row">
                <label className="field"><span>Efectivo</span><span className="money-input"><span>$</span>
                  <input id="mixedCash" type="number" min="0" step="0.01" inputMode="decimal" placeholder="0.00" value={mixCash} onChange={(e) => setMixCash(e.target.value)} /></span></label>
                <label className="field"><span>Tarjeta</span><span className="money-input"><span>$</span>
                  <input id="mixedCard" type="number" min="0" step="0.01" inputMode="decimal" placeholder="0.00" value={mixCard} onChange={(e) => setMixCard(e.target.value)} /></span></label>
              </div>
              {toCents(mixCard) > 0 && (
                <div className="field-row">
                  <label className="field"><span>Institución bancaria</span>
                    <select className="text-input" id="mixedBank" value={bank} onChange={(e) => setBank(e.target.value)}>
                      <option value="">Selecciona…</option>
                      {BANKS.map((b) => <option key={b} value={b}>{b}</option>)}
                    </select>
                  </label>
                  <label className="field"><span>Referencia de la terminal</span>
                    <input className="text-input" placeholder="Folio o autorización" autoComplete="off" value={reference} onChange={(e) => setReference(e.target.value)} />
                  </label>
                </div>
              )}
              <div className={'change-row' + (typed && !check.ok ? ' is-short' : '')}>
                <span>Cambio en efectivo</span><strong>{!typed ? formatMoney(0) : check.ok ? formatMoney(check.change) : check.error}</strong>
              </div>
            </div>
          )}

          {method === 'voucher' && (
            <div className="pay-panel">
              <label className="field"><span>Devolución con saldo a favor</span>
                <select className="text-input" id="voucherId" value={voucherId} onChange={(e) => setVoucherId(e.target.value)}>
                  {credits.map((c) => <option key={c.id} value={c.id}>{c.id}, saldo {formatMoney(c.credit!.remaining)}, vence {c.credit!.expiresAt}</option>)}
                </select>
              </label>
              <div className="change-row"><span>Saldo aplicado</span><strong id="voucherApplied">{formatMoney(applied)}</strong></div>
              {rest > 0 && (
                <>
                  <div className="change-row"><span>Resta por cobrar</span><strong id="voucherRest">{formatMoney(rest)}</strong></div>
                  <label className="field"><span>Cobrar el resto con</span>
                    <select className="text-input" value={restMethod} onChange={(e) => setRestMethod(e.target.value as 'cash' | 'card' | 'transfer')}>
                      <option value="cash">Efectivo</option><option value="card">Tarjeta</option><option value="transfer">Transferencia</option>
                    </select>
                  </label>
                  {restMethod === 'cash' && (
                    <label className="field"><span>Efectivo recibido</span><span className="money-input"><span>$</span>
                      <input type="number" min="0" step="0.01" inputMode="decimal" placeholder="0.00" value={cash} onChange={(e) => setCash(e.target.value)} /></span></label>
                  )}
                  {restMethod === 'card' && (
                    <label className="field"><span>Institución bancaria</span>
                      <select className="text-input" value={bank} onChange={(e) => setBank(e.target.value)}>
                        <option value="">Selecciona…</option>
                        {BANKS.map((b) => <option key={b} value={b}>{b}</option>)}
                      </select>
                    </label>
                  )}
                  {restMethod !== 'cash' && (
                    <label className="field"><span>Referencia</span>
                      <input className="text-input" placeholder="Folio, autorización o clave de rastreo" autoComplete="off" value={reference} onChange={(e) => setReference(e.target.value)} />
                    </label>
                  )}
                  {restMethod === 'cash' && (
                    <div className={'change-row' + (typed && !check.ok ? ' is-short' : '')}>
                      <span>Cambio</span><strong>{!typed ? formatMoney(0) : check.ok ? formatMoney(check.change) : check.error}</strong>
                    </div>
                  )}
                </>
              )}
              <p className="inline-note"><Icon name="i-info" />El saldo a favor viene de una devolución de este mismo cliente y no mueve efectivo.</p>
            </div>
          )}

          <p className="pay-footnote">Ticket térmico de 75 mm. La factura se emite por separado desde Facturación.</p>
          <footer className="modal-actions">
            <button className="btn btn-outline" onClick={finish}>Cancelar</button>
            <button className="btn btn-primary btn-lg" id="confirmPay" disabled={!check.ok || busy} onClick={confirm}>{busy ? 'Grabando…' : 'Cobrar'}</button>
          </footer>
        </div>
      ) : (
        <div className="success-view">
          <span className="success-mark"><Icon name="i-check" /></span>
          <h3>Venta cobrada</h3>
          <p className="success-sub">Ticket {done.folio} guardado en {ctx.branch?.register}.</p>
          <strong className="success-amount">{formatMoney(done.sale.total)}</strong>
          <div className="success-rows">
            {done.change > 0 && <div><span>Cambio</span><strong id="successChange">{formatMoney(done.change)}</strong></div>}
            <div><span>Forma de pago</span><strong>{done.sale.methodLabel}</strong></div>
            <div><span>Impresión</span><strong id="printStatus">{done.print.ok ? 'Ticket enviado a POS80' : done.print.queued ? 'Impresora no disponible: trabajo en cola' : `No se pudo imprimir: ${done.print.error ?? 'error desconocido'}`}</strong></div>
            <div><span>Sincronización</span><strong>{done.online ? 'En línea' : 'En cola (sin conexión)'}</strong></div>
          </div>
          <pre className="ticket-preview" aria-label="Vista previa del ticket">{done.ticket.join('\n')}</pre>
          <div className="modal-actions">
            <button className="btn btn-outline" onClick={reprint}>Reimprimir ticket</button>
            <button className="btn btn-primary" id="successNewSaleBtn" onClick={finish}>Nueva venta</button>
          </div>
        </div>
      )}
    </Modal>
  );
}
