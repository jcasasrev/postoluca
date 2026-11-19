import { useCallback, useEffect, useState } from 'react';
import { cancelInvoice, eligiblePayments, eligibleTickets, invoiceIndividual, issueGlobal, issuePayment, type PendingPayment } from '../../data/invoiceService';
import { repos } from '../../data/repositories';
import type { Customer, InvoiceDoc, Sale } from '../../data/types';
import { globalInvoiceHeader } from '../../domain/invoicing';
import { can } from '../../domain/permissions';
import { formatMoney } from '../../domain/money';
import { dayKey, filterSales } from '../../domain/reports';
import { useConnection } from '../../stores/connection';
import { useSession } from '../../stores/session';
import { useToast } from '../../stores/ui';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { useSaleContext } from '../venta/useSaleContext';
import { downloadInvoiceXml, EMAIL_RE, emailInvoice, printInvoicePdf } from './cfdiActions';

const timeFmt = new Intl.DateTimeFormat('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false });
const TAG: Record<string, string> = { Pendiente: 'muted', Global: 'info', Facturado: 'ok', Cancelado: 'danger' };
const CFDI_USES = [['G01', 'G01 Adquisición de mercancías'], ['G03', 'G03 Gastos en general'], ['S01', 'S01 Sin efectos fiscales'], ['P01', 'P01 Por definir']];
const PAY_METHODS = [['PUE', 'PUE Pago en una sola exhibición'], ['PPD', 'PPD Pago en parcialidades o diferido']];
const PAY_FORMS = [['01', '01 Efectivo'], ['02', '02 Cheque nominativo'], ['03', '03 Transferencia electrónica'], ['04', '04 Tarjeta de crédito'], ['28', '28 Tarjeta de débito'], ['99', '99 Por definir']];
/** El backend puede traer el código solo o con texto ("03 Transferencia"); se toma el primer token. */
const catalogCode = (raw: string | undefined, options: string[][]) => {
  const v = (raw ?? '').trim().split(/s+/)[0]?.toUpperCase() ?? '';
  return options.some(([c]) => c === v) ? v : '';
};
const ERRORS: Record<string, string> = {
  offline: 'El timbrado requiere conexión.', invalid_rfc: 'El RFC no tiene un formato válido.', cfdi_use_required: 'Elige el uso de CFDI.',
  pay_method_required: 'Elige el método de pago.', pay_form_required: 'Elige la forma de pago.',
  email_required: 'Captura un correo válido para enviar el XML y PDF.', not_found: 'Documento inexistente.', not_invoiceable: 'Este ticket ya no se puede facturar.',
  authorization_required: 'Se requiere autorización.', already_issued: 'Ya existe una factura global de este día y sucursal.',
  nothing_to_invoice: 'No hay tickets elegibles para la global.', already_cancelled: 'La factura ya está cancelada.',
  ppd_required: 'Crédito y apartado se facturan en PPD con forma de pago 99 Por definir.',
  has_payments: 'La factura tiene complementos de pago vigentes: cancélalos primero.', not_invoiced: 'La venta aún no tiene factura vigente.'
};

export function Facturacion() {
  const ctx = useSaleContext();
  const online = useConnection((s) => s.online);
  const day = dayKey(new Date().toISOString());
  const [sales, setSales] = useState<Sale[]>([]);
  const [docs, setDocs] = useState<InvoiceDoc[]>([]);
  const [eligible, setEligible] = useState<Sale[]>([]);
  const [invoicing, setInvoicing] = useState<Sale | null>(null);
  const [globalOpen, setGlobalOpen] = useState(false);
  const [cancelling, setCancelling] = useState<InvoiceDoc | null>(null);
  const [nextFolio, setNextFolio] = useState('');
  const [pending, setPending] = useState<PendingPayment[]>([]);
  const [stamping, setStamping] = useState('');

  const load = useCallback(async () => {
    const all = await repos.sale.list(ctx.companyId);
    setSales(filterSales(all, { companyId: ctx.companyId, branch: ctx.branchKey, day }).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    setDocs((await repos.invoice.listByBranch(ctx.companyId, ctx.branchKey)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    setEligible(await eligibleTickets(ctx.companyId, ctx.branchKey, day));
    setNextFolio(await repos.folio.peek(ctx.companyId, ctx.branchKey, 'invoice'));
    setPending(await eligiblePayments(ctx.companyId, ctx.branchKey));
  }, [ctx.companyId, ctx.branchKey, day]);
  useEffect(() => { void load(); }, [load]);

  const show = useToast((s) => s.show);
  const [busyPdf, setBusyPdf] = useState('');
  const [emailing, setEmailing] = useState<InvoiceDoc | null>(null);
  /** XML y PDF se generan en el navegador: funcionan sin conexión y sirven para factura, global y nota de crédito. */
  const act = async (d: InvoiceDoc, action: 'xml' | 'print') => {
    setBusyPdf(d.id);
    try {
      if (action === 'xml') { await downloadInvoiceXml(ctx, d); show(`XML de ${d.id} descargado.`); }
      else if (!(await printInvoicePdf(ctx, d))) show('El navegador bloqueó la ventana de impresión; permite ventanas emergentes.', 'warn');
    } catch {
      show(action === 'xml' ? 'No se pudo generar el XML del comprobante.' : 'No se pudo generar el comprobante para imprimir.', 'warn');
    } finally {
      setBusyPdf('');
    }
  };

  const stampPayment = async (p: PendingPayment) => {
    setStamping(p.payment.id);
    try {
      const r = await issuePayment({ companyId: ctx.companyId, branch: ctx.branchKey, paymentId: p.payment.id });
      if (!r.ok) { show(r.reason === 'offline' ? ERRORS.offline : r.reason === 'already_issued' ? 'Ese abono ya tiene complemento.' : ERRORS.not_invoiced, 'warn'); return; }
      show(`Complemento de pago ${r.doc.id} timbrado (parcialidad ${r.doc.installment}).`);
      await load();
    } finally { setStamping(''); }
  };

  const issuedGlobal = docs.find((d) => d.kind === 'global' && d.day === day && !d.cancelled);
  const globalAmount = eligible.reduce((s, t) => s + t.total, 0);

  return (
    <>
      <div className="page-head">
        <div>
          <h2 className="display-md">Facturación</h2>
          <p className="lede">CFDI 4.0 con CSD y PAC de {ctx.company?.short}. El timbrado requiere conexión.</p>
        </div>
        <div className="page-actions">
          <button className="btn btn-primary" id="globalInvoiceBtn" disabled={!online || !!issuedGlobal || !eligible.length} onClick={() => setGlobalOpen(true)}>
            <Icon name="i-invoice" />Factura global
          </button>
        </div>
      </div>

      {!online && <div className="callout" role="alert"><Icon name="i-wifi-off" /><p>Sin conexión: la facturación individual y la factura global no funcionan offline. Los tickets quedan pendientes.</p></div>}

      <div className="fiscal-strip">
        <div className="fiscal-item"><Icon name="i-shield" /><div><span>CSD vigente</span><strong>{ctx.company?.csd || '—'}</strong></div></div>
        <div className="fiscal-item"><Icon name={online ? 'i-wifi' : 'i-wifi-off'} /><div><span>{online ? 'PAC en línea' : 'PAC sin conexión'}</span><strong>{online ? 'Sin incidencias' : 'Reintento al reconectar'}</strong></div></div>
        <div className="fiscal-item"><Icon name="i-invoice" /><div><span>Serie {ctx.company?.invoiceSerie}</span><strong>Siguiente folio {nextFolio}</strong></div></div>
        <div className="fiscal-item"><Icon name="i-clock" /><div><span>Corte global</span><strong>20:00, hora local</strong></div></div>
      </div>

      <div className="invoice-layout">
        <div>
          <section className="panel">
            <div className="panel-head">
              <div><h3 className="panel-title">Tickets de hoy</h3><p className="panel-sub">Solo tickets de esta empresa y sucursal</p></div>
              <span className="tag" id="invoiceEligibleTag">{issuedGlobal ? 'Factura global emitida' : `${eligible.length} elegibles para global`}</span>
            </div>
            <div className="table-scroll">
              <table className="data-table invoice-table">
                <thead><tr><th>Folio</th><th>Hora</th><th>Cliente</th><th className="num">Total</th><th>Estado</th><th /></tr></thead>
                <tbody id="invoiceBody">
                  {sales.map((s) => (
                    <tr key={s.id} data-ticket={s.id}>
                      <td><strong>{s.id}</strong>{s.method === 'credit' && <span className="cell-sub">{s.origin === 'layaway' ? 'Apartado' : 'Crédito'}</span>}</td><td>{timeFmt.format(new Date(s.createdAt))}</td>
                      <td>{s.customerName}{s.rfc && <span className="cell-sub">{s.rfc}</span>}</td>
                      <td className="num">{formatMoney(s.total)}</td>
                      <td><span className={'tag ' + (TAG[s.status] ?? 'muted')}>{s.status}</span></td>
                      <td>
                        {s.status === 'Pendiente'
                          ? <button className="invoice-action" disabled={!online} title={online ? '' : 'Requiere conexión'} onClick={() => setInvoicing(s)}>Facturar</button>
                          : <span className="cell-sub">{s.status === 'Facturado' ? 'Timbrado' : s.status === 'Global' ? 'En global' : 'Sin acción'}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {pending.length > 0 && (
            <section className="panel" style={{ marginTop: 16 }} id="pendingPayments">
              <div className="panel-head"><div><h3 className="panel-title">Complementos de pago pendientes</h3><p className="panel-sub">Abonos de crédito y apartado con factura PPD</p></div><span className="tag warn">{pending.length}</span></div>
              <div className="table-scroll">
                <table className="data-table">
                  <thead><tr><th>Abono</th><th>Cuenta</th><th>Cliente</th><th className="num">Monto</th><th /></tr></thead>
                  <tbody>
                    {pending.map((p) => (
                      <tr key={p.payment.id} data-payment={p.payment.id}>
                        <td><strong>{p.payment.id}</strong><span className="cell-sub">{p.payment.note || 'Abono'}</span></td>
                        <td>{p.sale.id}<span className="cell-sub">Factura {p.invoice.id}</span></td>
                        <td>{p.payment.customerName}</td><td className="num">{formatMoney(p.payment.amount)}</td>
                        <td><button className="invoice-action" disabled={!online || stamping === p.payment.id} title={online ? '' : 'Requiere conexión'} onClick={() => void stampPayment(p)}>Timbrar complemento</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section className="panel" style={{ marginTop: 16 }}>
            <div className="panel-head"><div><h3 className="panel-title">Comprobantes emitidos</h3><p className="panel-sub">XML y PDF guardados por empresa</p></div></div>
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>Folio</th><th>Tipo</th><th>Receptor</th><th className="num">Total</th><th>UUID</th><th /></tr></thead>
                <tbody id="issuedBody">
                  {docs.map((d) => (
                    <tr key={d.id} data-invoice={d.id}>
                      <td><strong>{d.id}</strong></td>
                      <td><span className={'tag ' + (d.kind === 'credit_note' || d.kind === 'payment' ? 'warn' : d.kind === 'global' ? 'info' : 'ok')}>{d.kind === 'credit_note' ? 'Nota de crédito' : d.kind === 'payment' ? `Complemento ${d.installment ?? ''}`.trim() : d.kind === 'global' ? 'Global' : 'Individual'}</span>{d.cancelled && <span className="tag danger">Cancelada</span>}</td>
                      <td>{d.name ?? d.rfc}<span className="cell-sub">{d.rfc}</span></td>
                      <td className="num">{formatMoney(d.total)}</td><td className="mono">{d.uuid}</td>
                      <td className="invoice-actions">
                        <button className="invoice-action" aria-label={`Descargar XML ${d.id}`} disabled={busyPdf === d.id} onClick={() => void act(d, 'xml')}>XML</button>
                        <button className="invoice-action" aria-label={`Imprimir ${d.id}`} disabled={busyPdf === d.id} onClick={() => void act(d, 'print')}>Imprimir</button>
                        <button className="invoice-action" aria-label={`Enviar por correo ${d.id}`} onClick={() => setEmailing(d)}>Email</button>
                        {d.kind !== 'credit_note' && !d.cancelled && <button className="invoice-action" disabled={!online} onClick={() => setCancelling(d)}>Cancelar</button>}
                      </td>
                    </tr>
                  ))}
                  {docs.length === 0 && <tr><td colSpan={6}><span className="empty-line">Aún no hay comprobantes emitidos en esta sucursal.</span></td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <div className="invoice-side">
          <section className="panel global-card">
            <div className="panel-head"><div><h3 className="panel-title">Factura global del día</h3><p className="panel-sub">Público en general</p></div></div>
            <div className="panel-body">
              <div className="global-amount" id="globalAmount">{formatMoney(globalAmount)}</div>
              <dl className="detail-list">
                <div><dt>RFC receptor</dt><dd>XAXX010101000</dd></div><div><dt>Razón social</dt><dd>PUBLICO EN GENERAL</dd></div>
                <div><dt>Uso CFDI</dt><dd>S01</dd></div><div><dt>Régimen receptor</dt><dd>616</dd></div>
                <div><dt>Periodicidad</dt><dd>01 Diario</dd></div><div><dt>Tickets</dt><dd id="globalCardTickets">{eligible.length}</dd></div>
              </dl>
              <p className="inline-note"><Icon name="i-lock" />Requiere autorización de administrador.</p>
              <button className="btn btn-primary btn-block" disabled={!online || !!issuedGlobal || !eligible.length} onClick={() => setGlobalOpen(true)}>Revisar y emitir</button>
            </div>
          </section>
          <div className="callout"><Icon name="i-info" /><p>Los tickets facturados individualmente y los cancelados quedan fuera de la global. El XML y el PDF se guardan por empresa.</p></div>
        </div>
      </div>

      <InvoiceModal sale={invoicing} onClose={() => setInvoicing(null)} onDone={load} />
      <GlobalModal open={globalOpen} tickets={eligible} day={day} onClose={() => setGlobalOpen(false)} onDone={load} />
      <EmailModal doc={emailing} onClose={() => setEmailing(null)} />
      <CancelModal doc={cancelling} onClose={() => setCancelling(null)} onDone={load} />
    </>
  );
}

function usePin() {
  const ctx = useSaleContext();
  const authorize = useSession((s) => s.authorize);
  const privileged = can(ctx.user.role, 'fiscal_config');
  return { privileged, check: (pin: string) => (privileged ? ctx.user.name : authorize(pin) ? 'Administrador' : '') };
}

function InvoiceModal({ sale, onClose, onDone }: { sale: Sale | null; onClose(): void; onDone(): Promise<void> }) {
  const ctx = useSaleContext();
  const show = useToast((s) => s.show);
  const [customer, setCustomer] = useState<Customer | undefined>();
  const [form, setForm] = useState({ rfc: '', name: '', cfdiUse: 'G03', payMethod: 'PUE', payForm: '01', email: '' });
  const [error, setError] = useState('');

  useEffect(() => {
    if (!sale) return;
    setError('');
    void repos.customer.byId(ctx.companyId, sale.customerId).then((c) => {
      setCustomer(c);
      setForm({
        rfc: c?.rfc ?? '', name: c?.name ?? sale.customerName,
        cfdiUse: catalogCode(c?.cfdi?.use, CFDI_USES) || 'G03',
        payMethod: sale.method === 'credit' ? 'PPD' : catalogCode(c?.cfdi?.payMethod, PAY_METHODS) || 'PUE',
        payForm: sale.method === 'credit' ? '99' : catalogCode(c?.cfdi?.payForm, PAY_FORMS) || '01',
        email: c?.email ?? ''
      });
    });
  }, [sale, ctx.companyId]);

  const save = async () => {
    if (!sale) return;
    const r = await invoiceIndividual({ companyId: ctx.companyId, branch: ctx.branchKey, saleId: sale.id, ...form });
    if (!r.ok) { setError(ERRORS[r.reason]); return; }
    show(`Factura ${r.doc.id} timbrada. XML y PDF enviados a ${form.email}.`);
    await onDone();
    onClose();
  };

  return (
    <Modal
      open={sale !== null} onClose={onClose} title="Facturar ticket" sub={sale ? `${sale.id} · ${formatMoney(sale.total)}` : ''}
      footer={<>
        <button className="btn btn-outline" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" id="confirmInvoice" onClick={save}>Timbrar factura</button>
      </>}
    >
      <div className="form-grid">
        <label className="field"><span>RFC receptor</span><input className="text-input" id="invoiceRfc" maxLength={13} value={form.rfc} onChange={(e) => setForm({ ...form, rfc: e.target.value })} /></label>
        <label className="field"><span>Razón social</span><input className="text-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
        <label className="field"><span>Uso de CFDI</span>
          <select className="text-input" id="invoiceUse" value={form.cfdiUse} onChange={(e) => setForm({ ...form, cfdiUse: e.target.value })}>
            {CFDI_USES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </label>
        <label className="field"><span>Método de pago</span>
          <select className="text-input" id="invoicePayMethod" disabled={sale?.method === 'credit'} value={form.payMethod} onChange={(e) => setForm({ ...form, payMethod: e.target.value })}>
            {PAY_METHODS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </label>
        <label className="field"><span>Forma de pago</span>
          <select className="text-input" id="invoicePayForm" disabled={sale?.method === 'credit'} value={form.payForm} onChange={(e) => setForm({ ...form, payForm: e.target.value })}>
            {PAY_FORMS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </label>
        <label className="field"><span>Correo de facturación</span><input className="text-input" id="invoiceEmail" type="email" placeholder="cliente@correo.mx" value={form.email} onChange={(e) => { setForm({ ...form, email: e.target.value }); setError(''); }} /></label>
      </div>
      {customer?.rfc === '' && <p className="inline-note"><Icon name="i-info" />El cliente no tiene RFC registrado; captúralo para facturar.</p>}
      {error && <p className="login-message" role="alert">{error}</p>}
      {sale?.method === 'credit' && <p className="inline-note"><Icon name="i-info" />{sale.origin === 'layaway' ? 'Apartado' : 'Venta a crédito'}: se factura en PPD y cada abono se ampara con un complemento de pago.</p>}
      <p className="inline-note"><Icon name="i-invoice" />Se entrega XML y PDF al correo. El ticket térmico no sustituye al CFDI.</p>
    </Modal>
  );
}

function GlobalModal({ open, tickets, day, onClose, onDone }: { open: boolean; tickets: Sale[]; day: string; onClose(): void; onDone(): Promise<void> }) {
  const ctx = useSaleContext();
  const show = useToast((s) => s.show);
  const { privileged, check } = usePin();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const header = globalInvoiceHeader();

  useEffect(() => { if (open) { setPin(''); setError(''); } }, [open]);

  const issue = async () => {
    const who = check(pin);
    if (!who) { setError('PIN de administrador incorrecto.'); return; }
    const r = await issueGlobal({ companyId: ctx.companyId, branch: ctx.branchKey, day, authorizedBy: who });
    if (!r.ok) { setError(ERRORS[r.reason]); return; }
    show(`Factura global ${r.doc.id} timbrada con ${r.doc.saleIds.length} tickets.`);
    await onDone();
    onClose();
  };

  return (
    <Modal
      open={open} onClose={onClose} title="Factura global" sub={`${ctx.company?.short}, ${ctx.branch?.name}`}
      footer={<>
        <button className="btn btn-outline" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" id="confirmGlobal" onClick={issue}>Emitir factura global</button>
      </>}
    >
      <div className="global-amount">{formatMoney(tickets.reduce((s, t) => s + t.total, 0))}</div>
      <dl className="detail-list">
        <div><dt>RFC receptor</dt><dd>{header.rfc}</dd></div><div><dt>Nombre</dt><dd>{header.name}</dd></div>
        <div><dt>Uso CFDI</dt><dd>{header.cfdiUse}</dd></div><div><dt>Régimen receptor</dt><dd>{header.regime}</dd></div>
        <div><dt>Periodicidad</dt><dd>{header.periodicity} Diario</dd></div><div><dt>Periodo</dt><dd>{day}</dd></div>
      </dl>
      <ul className="check-list">
        {tickets.map((t) => <li key={t.id}><Icon name="i-check" />{t.id} · {formatMoney(t.total)}</li>)}
      </ul>
      {!privileged && (
        <label className="field"><span>PIN de administrador</span>
          <input className="text-input pin-input" id="globalPin" type="password" inputMode="numeric" maxLength={4} placeholder="••••" autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value)} />
        </label>
      )}
      {error && <p className="login-message" role="alert">{error}</p>}
      <p className="inline-note"><Icon name="i-info" />Cada ticket se incluye como concepto con su folio. Excluye cancelados y facturados individualmente.</p>
    </Modal>
  );
}

function CancelModal({ doc, onClose, onDone }: { doc: InvoiceDoc | null; onClose(): void; onDone(): Promise<void> }) {
  const ctx = useSaleContext();
  const show = useToast((s) => s.show);
  const { privileged, check } = usePin();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  useEffect(() => { if (doc) { setPin(''); setError(''); } }, [doc]);

  const cancel = async () => {
    if (!doc) return;
    const who = check(pin);
    if (!who) { setError('PIN de administrador incorrecto.'); return; }
    const r = await cancelInvoice({ companyId: ctx.companyId, invoiceId: doc.id, authorizedBy: who });
    if (!r.ok) { setError(ERRORS[r.reason]); return; }
    show(doc.kind === 'payment' ? `Complemento ${doc.id} cancelado.` : `Factura ${doc.id} cancelada con nota de crédito ${r.creditNote.id}.`);
    await onDone();
    onClose();
  };

  return (
    <Modal
      open={doc !== null} onClose={onClose} title="Cancelar factura" sub={doc ? `${doc.id} · ${formatMoney(doc.total)}` : ''}
      footer={<>
        <button className="btn btn-outline" onClick={onClose}>Volver</button>
        <button className="btn btn-primary" id="confirmCancelInvoice" onClick={cancel}>Cancelar con nota de crédito</button>
      </>}
    >
      <p className="inline-note"><Icon name="i-alert" />La cancelación se documenta con una nota de crédito (CFDI de egreso) y libera los tickets.</p>
      {!privileged && (
        <label className="field"><span>PIN de administrador</span>
          <input className="text-input pin-input" type="password" inputMode="numeric" maxLength={4} placeholder="••••" autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value)} />
        </label>
      )}
      {error && <p className="login-message" role="alert">{error}</p>}
    </Modal>
  );
}

function EmailModal({ doc, onClose }: { doc: InvoiceDoc | null; onClose(): void }) {
  const ctx = useSaleContext();
  const show = useToast((s) => s.show);
  const online = useConnection((s) => s.online);
  const [to, setTo] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!doc) return;
    setError(''); setMessage(''); setTo(doc.email ?? '');
    if (!doc.email && doc.kind !== 'global') {
      // Sin correo en el comprobante: se propone el del cliente de la venta.
      void repos.sale.byId(ctx.companyId, doc.saleIds[0]).then((s) => s && repos.customer.byId(ctx.companyId, s.customerId)).then((c) => c?.email && setTo(c.email));
    }
  }, [doc, ctx.companyId]);

  const send = async () => {
    if (!doc) return;
    if (!EMAIL_RE.test(to.trim())) { setError('Captura un correo válido.'); return; }
    setBusy(true);
    try {
      await emailInvoice(ctx, doc, to, message);
      show(online ? `Envío a ${to.trim()} solicitado: se enviará XML y PDF al sincronizar.` : `Sin conexión: el envío a ${to.trim()} quedó en cola y se hará al reconectar.`);
      onClose();
    } catch {
      setError('No se pudo registrar el envío.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={doc !== null} onClose={onClose} title="Enviar por correo" sub={doc ? `${doc.id} · ${doc.name ?? doc.rfc}` : ''}
      footer={<>
        <button className="btn btn-outline" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" id="confirmEmailInvoice" disabled={busy} onClick={() => void send()}>Enviar</button>
      </>}
    >
      <label className="field"><span>Correo del destinatario</span>
        <input className="text-input" id="invoiceEmailTo" type="email" placeholder="cliente@correo.mx" autoComplete="off" value={to} onChange={(e) => { setTo(e.target.value); setError(''); }} />
      </label>
      <label className="field"><span>Mensaje (opcional)</span>
        <input className="text-input" maxLength={160} placeholder="Adjuntamos su comprobante fiscal" autoComplete="off" value={message} onChange={(e) => setMessage(e.target.value)} />
      </label>
      <p className="inline-note"><Icon name="i-invoice" />Se adjuntan el XML y el PDF (tamaño carta) del comprobante.</p>
      {error && <p className="login-message" role="alert">{error}</p>}
    </Modal>
  );
}
