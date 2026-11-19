import { useCallback, useEffect, useMemo, useState } from 'react';
import { eligiblePayments } from '../../data/invoiceService';
import { openAccounts, registerPayment, type Account } from '../../data/creditService';
import { repos } from '../../data/repositories';
import { norm } from '../../data/seed/helpers';
import type { Payment } from '../../data/types';
import { allocatePayment } from '../../domain/allocation';
import { formatMoney, toCents } from '../../domain/money';
import { BANKS, type TenderMethod } from '../../domain/payment';
import { useShift } from '../../stores/shift';
import { useToast, useUi } from '../../stores/ui';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { useGuard } from '../../ui/useGuard';
import { API_MODE } from '../../api';
import { can } from '../../domain/permissions';
import { printPaymentReceipt } from './receipt';
import { syncCarteraNow } from '../../app/sync';
import { paginate } from '../../domain/pagination';
import { Pagination } from '../../ui/Pagination';
import { useSaleContext } from '../venta/useSaleContext';

const dateFmt = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' });
const today = () => new Date().toISOString().slice(0, 10);

function dueTag(a: Account) {
  if (!a.dueDate) return null;
  const days = Math.round((new Date(a.dueDate + 'T12:00:00').getTime() - Date.now()) / 86400000);
  if (days < 0) return <span className="tag warn">Vencido</span>;
  return <span className="tag muted">Vence {dateFmt.format(new Date(a.dueDate + 'T12:00:00'))}</span>;
}

export function Pagos() {
  const ctx = useSaleContext();
  const show = useToast((s) => s.show);
  const setView = useUi((s) => s.setView);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [recent, setRecent] = useState<Payment[]>([]);
  const [filter, setFilter] = useState<'all' | 'layaway' | 'credit'>('all');
  const [search, setSearch] = useState('');
  const [modalFor, setModalFor] = useState<Account | 'new' | null>(null);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(25);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setAccounts(await openAccounts(ctx.companyId, ctx.branchKey));
    const pays = await repos.payment.listByBranch(ctx.companyId, ctx.branchKey);
    setRecent(pays.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  }, [ctx.companyId, ctx.branchKey]);
  useEffect(() => {
    void load(); // primero la copia local; luego, si hay conexión, la cartera fresca del backend
    if (API_MODE === 'api' && navigator.onLine) void syncCarteraNow().then(async (ok) => { if (ok) await load(); });
  }, [load]);

  const layaways = accounts.filter((a) => a.kind === 'layaway');
  const credits = accounts.filter((a) => a.kind === 'credit');
  const sum = (l: Account[]) => l.reduce((s, a) => s + a.balance, 0);
  const todayPays = recent.filter((p) => p.createdAt.slice(0, 10) === today());
  const q = norm(search);
  const filtered = useMemo(
    () => accounts.filter((a) => (filter === 'all' || a.kind === filter) && (!q || norm(`${a.id} ${a.customerId} ${a.customerName}`).includes(q))),
    [accounts, filter, q]
  );
  const visible = useMemo(() => paginate(filtered, page, size), [filtered, page, size]);
  useEffect(() => setPage(1), [filter, q, size]);
  const canReprint = can(ctx.user.role, 'reprint_ticket'); // AGENTS.md §6.3: solo con permiso y queda auditado
  const reprint = async (p: Payment) => {
    const r = await printPaymentReceipt(ctx, [p], { reprint: true });
    show(r.ok ? `Comprobante ${p.id} reimpreso.` : r.queued ? 'La impresora no responde: la reimpresión quedó en cola.' : `No se pudo reimprimir${r.error ? ` (${r.error})` : ''}.`, r.ok ? undefined : 'warn');
  };
  const refresh = async () => {
    setRefreshing(true);
    const ok = await syncCarteraNow();
    await load();
    setRefreshing(false);
    show(ok ? 'Cartera actualizada.' : 'No se pudo actualizar la cartera; se muestra la última copia local.', ok ? undefined : 'warn');
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h2 className="display-md">Pagos y cobranza</h2>
          <p className="lede">Abonos y liquidaciones de apartados y ventas a crédito de {ctx.company?.short}. Cada cobro se refleja en la caja del turno.</p>
        </div>
        <div className="page-actions">
          {API_MODE === 'api' && <button className="btn btn-outline btn-sm" id="refreshCarteraBtn" disabled={refreshing} onClick={refresh}><Icon name="i-refresh" />{refreshing ? 'Actualizando…' : 'Actualizar cartera'}</button>}
          <button className="btn btn-primary btn-sm" id="newPaymentBtn" onClick={() => (ctx.shift?.open ? setModalFor('new') : (show('Abre un turno antes de registrar cobros.', 'warn'), setView('turno')))}>
            <Icon name="i-cash" />Registrar pago
          </button>
          <span className="tag"><Icon name="i-shield" />Operación con trazabilidad</span>
        </div>
      </div>

      <div className="stat-band">
        <div className="stat"><span className="stat-label">Saldo por cobrar</span><strong className="stat-value" id="paymentOutstanding">{formatMoney(sum(accounts))}</strong><span className="stat-meta">{accounts.length} {accounts.length === 1 ? 'cuenta activa' : 'cuentas activas'}</span></div>
        <div className="stat"><span className="stat-label">Apartados</span><strong className="stat-value">{formatMoney(sum(layaways))}</strong><span className="stat-meta">{layaways.length} {layaways.length === 1 ? 'apartado activo' : 'apartados activos'}</span></div>
        <div className="stat"><span className="stat-label">Crédito</span><strong className="stat-value">{formatMoney(sum(credits))}</strong><span className="stat-meta">{credits.length} {credits.length === 1 ? 'venta abierta' : 'ventas abiertas'}</span></div>
        <div className="stat"><span className="stat-label">Cobrado hoy</span><strong className="stat-value">{formatMoney(todayPays.reduce((s, p) => s + p.amount, 0))}</strong><span className="stat-meta">{todayPays.length} {todayPays.length === 1 ? 'pago registrado' : 'pagos registrados'}</span></div>
      </div>

      <div className="payment-layout">
        <section className="panel payment-main">
          <div className="panel-head payment-head">
            <div><h3 className="panel-title">Cuentas por cobrar</h3><p className="panel-sub">Apartados y crédito de la empresa activa</p></div>
            <div className="payment-tools">
              <div className="payment-filter" role="group" aria-label="Filtrar cuentas por cobrar">
                {([['all', 'Todas'], ['layaway', 'Apartados'], ['credit', 'Crédito']] as const).map(([k, t]) => (
                  <button key={k} type="button" className={filter === k ? 'is-active' : ''} onClick={() => setFilter(k)}>{t}</button>
                ))}
              </div>
              <label className="search-field payment-search">
                <Icon name="i-search" />
                <input id="paymentSearch" type="search" placeholder="Cliente o folio" autoComplete="off" aria-label="Buscar cuenta por cobrar" value={search} onChange={(e) => setSearch(e.target.value)} />
              </label>
            </div>
          </div>
          <div className="panel-body">
            <div className="payment-list">
              {visible.map((a) => {
                const pct = a.total ? Math.min(100, Math.round((a.paid / a.total) * 100)) : 0;
                return (
                  <article key={a.id} className="payment-account" data-account={a.id}>
                    <div className="payment-account-head">
                      <div className="payment-account-id"><span className="payment-folio">{a.id}</span><span className={'tag' + (a.kind === 'layaway' ? ' info' : '')}>{a.kind === 'layaway' ? 'Apartado' : 'Crédito'}</span>{dueTag(a)}</div>
                    </div>
                    <div className="payment-account-main"><strong>{a.customerName}</strong><span>Abonado {formatMoney(a.paid)} de {formatMoney(a.total)}</span></div>
                    <div className="payment-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><span style={{ width: pct + '%' }} /></div>
                    <div className="payment-account-foot">
                      <div className="payment-account-balance"><span>Saldo</span><strong>{formatMoney(a.balance)}</strong></div>
                      <button className="btn btn-primary btn-sm" data-pay={a.id} onClick={() => (ctx.shift?.open ? setModalFor(a) : show('Abre un turno antes de registrar cobros.', 'warn'))}>
                        {a.kind === 'layaway' ? 'Registrar abono' : 'Cobrar crédito'}
                      </button>
                    </div>
                  </article>
                );
              })}
              {visible.length === 0 && (
                <div className="payment-empty">
                  <Icon name="i-cash" />
                  <strong>{accounts.length ? 'Sin cuentas que coincidan' : 'Sin cuentas por cobrar'}</strong>
                  <span>{accounts.length ? 'Ajusta el filtro o la búsqueda para ver otras cuentas.' : 'Los apartados y las ventas a crédito de esta empresa aparecerán aquí.'}</span>
                </div>
              )}
            </div>
            <Pagination label="cuentas" total={filtered.length} page={page} size={size} onPage={setPage} onSize={setSize} />
          </div>
        </section>

        <aside className="payment-side">
          <section className="panel">
            <div className="panel-head"><div><h3 className="panel-title">Últimos pagos</h3><p className="panel-sub">Abonos y liquidaciones registrados</p></div></div>
            <div className="panel-body">
              <div className="payment-recent">
                {recent.slice(0, 6).map((p) => (
                  <div key={p.id} className="payment-recent-item">
                    <div className="payment-recent-main"><strong>+{formatMoney(p.amount)}</strong><span>{p.customerName}<br />{p.targetId}, {p.methodLabel}</span></div>
                    <div className="payment-recent-meta"><span>{p.id}</span><span>{dateFmt.format(new Date(p.createdAt))}</span>
                      {canReprint && <button type="button" className="link-btn" aria-label={`Reimprimir comprobante ${p.id}`} onClick={() => void reprint(p)}>Reimprimir</button>}
                    </div>
                  </div>
                ))}
                {recent.length === 0 && <div className="payment-recent-empty">Aún no hay abonos ni liquidaciones registrados en esta sucursal.</div>}
              </div>
            </div>
          </section>
          <div className="callout"><Icon name="i-info" /><p>Un pago descuenta el saldo, repone el crédito disponible del cliente cuando aplica y suma a la caja del turno según la forma de cobro.</p></div>
        </aside>
      </div>

      <PaymentModal
        target={modalFor} accounts={accounts} onClose={() => setModalFor(null)}
        onDone={async () => { await load(); await useShift.getState().load(ctx.companyId); }}
      />
    </>
  );
}

function PaymentModal({ target, accounts, onClose, onDone }: { target: Account | 'new' | null; accounts: Account[]; onClose(): void; onDone(): Promise<void> }) {
  const ctx = useSaleContext();
  const show = useToast((s) => s.show);
  const [customerId, setCustomerId] = useState('');
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<TenderMethod>('cash');
  const [note, setNote] = useState('');
  const [bank, setBank] = useState('');
  const [reference, setReference] = useState('');
  const [error, setError] = useState('');

  const customers = useMemo(() => {
    const map = new Map<string, string>();
    accounts.forEach((a) => map.set(a.customerId, a.customerName));
    return [...map.entries()];
  }, [accounts]);

  useEffect(() => {
    if (!target) return;
    setAmount(''); setNote(''); setError(''); setMethod('cash'); setBank(''); setReference('');
    if (target === 'new') { setCustomerId(''); setSelected({}); }
    else { setCustomerId(target.customerId); setSelected({ [target.id]: true }); setAmount((target.balance / 100).toFixed(2)); }
  }, [target]);

  const open = target !== null;
  const mine = accounts.filter((a) => a.customerId === customerId);
  const chosen = mine.filter((a) => selected[a.id]);
  const cents = toCents(amount);
  const { allocations, unapplied } = allocatePayment(cents, chosen.map((a) => ({ id: a.id, balance: a.balance, dueDate: a.dueDate })));
  const applied = allocations.reduce((s, a) => s + a.amount, 0);
  const totalBalance = chosen.reduce((s, a) => s + a.balance, 0);
  const canSave = chosen.length > 0 && cents > 0 && unapplied === 0;

  const [save, saving] = useGuard(async () => {
    const r = await registerPayment({
      companyId: ctx.companyId, branch: ctx.branchKey, cashier: ctx.user.name, cashierCode: ctx.user.username,
      targets: chosen.map((a) => ({ kind: a.kind, id: a.id })), amount: cents, method, note, bank: bank || undefined, reference
    });
    if (!r.ok) {
      setError(r.reason === 'bank_required' ? 'Selecciona la institución bancaria de la tarjeta.' : r.reason === 'exceeds' ? 'El pago excede el saldo de las cuentas seleccionadas.' : r.reason === 'shift_closed' ? 'Abre un turno antes de registrar cobros.' : 'No se pudo registrar el pago.');
      return;
    }
    // Comprobante al cliente después de cada pago; un fallo de impresión no deshace el cobro: queda en cola y se avisa.
    const printed = await printPaymentReceipt(ctx, r.payments);
    const folios = r.payments.map((p) => p.id).join(', ');
    const owed = (await eligiblePayments(ctx.companyId, ctx.branchKey)).filter((p) => r.payments.some((x) => x.id === p.payment.id)).length;
    const compNote = owed ? ` ${owed === 1 ? 'Tiene' : 'Tienen'} complemento de pago pendiente en Facturación.` : '';
    if (printed.ok) show(`Pago registrado: ${folios}. Comprobante impreso.${compNote}`);
    else show(`Pago registrado: ${folios}. ${printed.queued ? 'La impresora no responde: el comprobante quedó en cola.' : `No se pudo imprimir el comprobante${printed.error ? ` (${printed.error})` : ''}.`}`, 'warn');
    await onDone();
    onClose();
  });

  return (
    <Modal
      open={open} onClose={onClose} title="Registrar pago" sub="Aplica un pago a una o varias cuentas del cliente" className="payment-modal"
      footer={<>
        <button className="btn btn-outline" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" id="confirmAccountPayment" disabled={!canSave || saving} onClick={save}>Registrar pago</button>
      </>}
    >
      <div className="form-grid payment-form-top">
        <label className="field"><span>Cliente</span>
          <select className="text-input" id="paymentCustomer" value={customerId} onChange={(e) => { setCustomerId(e.target.value); setSelected({}); setAmount(''); }}>
            <option value="">Selecciona un cliente</option>
            {customers.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label className="field"><span>Forma de pago</span>
          <select className="text-input" id="paymentMethod" value={method} onChange={(e) => setMethod(e.target.value as TenderMethod)}>
            <option value="cash">Efectivo</option><option value="card">Tarjeta</option><option value="transfer">Transferencia</option>
          </select>
        </label>
      </div>

{method !== 'cash' && (
        <div className="form-grid">
          {method === 'card' && (
            <label className="field"><span>Institución bancaria</span>
              <select className="text-input" value={bank} onChange={(e) => { setBank(e.target.value); setError(''); }}>
                <option value="">Selecciona…</option>
                {BANKS.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </label>
          )}
          <label className="field"><span>{method === 'card' ? 'Referencia de la terminal' : 'Referencia bancaria'}</span>
            <input className="text-input" placeholder={method === 'card' ? 'Folio o autorización' : 'Clave de rastreo o folio'} autoComplete="off" value={reference} onChange={(e) => setReference(e.target.value)} />
          </label>
        </div>
      )}

      <div className="payment-invoices-head">
        <div><strong>Cuentas a aplicar</strong><span>{customerId ? `${chosen.length} de ${mine.length} seleccionadas` : 'Selecciona un cliente para ver sus cuentas abiertas.'}</span></div>
      </div>
      <div className="payment-invoices">
        {mine.map((a) => (
          <label key={a.id} className="payment-invoice">
            <input type="checkbox" checked={!!selected[a.id]} aria-label={`Aplicar a ${a.id}`} onChange={(e) => setSelected({ ...selected, [a.id]: e.target.checked })} />
            <span className="payment-invoice-info"><strong>{a.id}</strong><span>{a.kind === 'layaway' ? 'Apartado' : 'Crédito'}{a.dueDate ? ', vence ' + dateFmt.format(new Date(a.dueDate + 'T12:00:00')) : ''}</span></span>
            <b>{formatMoney(a.balance)}</b>
          </label>
        ))}
      </div>

      <label className="field"><span>Monto del pago</span>
        <span className="money-input"><span>$</span><input id="paymentAmount" type="number" min="0" step="0.01" inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => { setAmount(e.target.value); setError(''); }} /></span>
      </label>
      <div className="payment-quick">
        {totalBalance > 0 && <button type="button" onClick={() => setAmount((totalBalance / 100).toFixed(2))}>Liquidar {formatMoney(totalBalance)}</button>}
      </div>
      <div className="payment-apply-summary">
        <div><span>Pago recibido</span><strong>{formatMoney(cents)}</strong></div>
        <div><span>Aplicado</span><strong id="paymentApplied">{formatMoney(applied)}</strong></div>
        <div><span>Sin aplicar</span><strong id="paymentAfter">{formatMoney(unapplied)}</strong></div>
      </div>
      <label className="field"><span>Nota (opcional)</span><input className="text-input" maxLength={60} placeholder="Comentario opcional" autoComplete="off" value={note} onChange={(e) => setNote(e.target.value)} /></label>
      {unapplied > 0 && <p className="login-message" role="alert">El pago excede el saldo seleccionado en {formatMoney(unapplied)}.</p>}
      {error && <p className="login-message" role="alert">{error}</p>}
    </Modal>
  );
}
