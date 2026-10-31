import { useCallback, useEffect, useState } from 'react';
import { cancelInvoice, eligibleTickets, invoiceIndividual, issueGlobal } from '../../data/invoiceService';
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

const timeFmt = new Intl.DateTimeFormat('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false });
const TAG: Record<string, string> = { Pendiente: 'muted', Global: 'info', Facturado: 'ok', Cancelado: 'danger' };
const CFDI_USES = [['G01', 'G01 Adquisición de mercancías'], ['G03', 'G03 Gastos en general'], ['S01', 'S01 Sin efectos fiscales'], ['P01', 'P01 Por definir']];
const ERRORS: Record<string, string> = {
  offline: 'El timbrado requiere conexión.', invalid_rfc: 'El RFC no tiene un formato válido.', cfdi_use_required: 'Elige el uso de CFDI.',
  email_required: 'Captura un correo válido para enviar el XML y PDF.', not_found: 'Documento inexistente.', not_invoiceable: 'Este ticket ya no se puede facturar.',
  authorization_required: 'Se requiere autorización.', already_issued: 'Ya existe una factura global de este día y sucursal.',
  nothing_to_invoice: 'No hay tickets elegibles para la global.', already_cancelled: 'La factura ya está cancelada.'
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

  const load = useCallback(async () => {
    const all = await repos.sale.list(ctx.companyId);
    setSales(filterSales(all, { companyId: ctx.companyId, branch: ctx.branchKey, day }).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    setDocs((await repos.invoice.listByBranch(ctx.companyId, ctx.branchKey)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    setEligible(await eligibleTickets(ctx.companyId, ctx.branchKey, day));
    setNextFolio(await repos.folio.peek(ctx.companyId, ctx.branchKey, 'invoice'));
  }, [ctx.companyId, ctx.branchKey, day]);
  useEffect(() => { void load(); }, [load]);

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
        <div className="fiscal-item"><Icon name="i-shield" /><div><span>CSD vigente</span><strong>{ctx.company?.csd}</strong></div></div>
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
                      <td><strong>{s.id}</strong></td><td>{timeFmt.format(new Date(s.createdAt))}</td>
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

          <section className="panel" style={{ marginTop: 16 }}>
            <div className="panel-head"><div><h3 className="panel-title">Comprobantes emitidos</h3><p className="panel-sub">XML y PDF guardados por empresa</p></div></div>
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>Folio</th><th>Tipo</th><th>Receptor</th><th className="num">Total</th><th>UUID</th><th /></tr></thead>
                <tbody id="issuedBody">
                  {docs.map((d) => (
                    <tr key={d.id} data-invoice={d.id}>
                      <td><strong>{d.id}</strong></td>
                      <td><span className={'tag ' + (d.kind === 'credit_note' ? 'warn' : d.kind === 'global' ? 'info' : 'ok')}>{d.kind === 'credit_note' ? 'Nota de crédito' : d.kind === 'global' ? 'Global' : 'Individual'}</span>{d.cancelled && <span className="tag danger">Cancelada</span>}</td>
                      <td>{d.name ?? d.rfc}<span className="cell-sub">{d.rfc}</span></td>
                      <td className="num">{formatMoney(d.total)}</td><td className="mono">{d.uuid}</td>
                      <td>{d.kind !== 'credit_note' && !d.cancelled && <button className="invoice-action" disabled={!online} onClick={() => setCancelling(d)}>Cancelar</button>}</td>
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
  const [form, setForm] = useState({ rfc: '', name: '', cfdiUse: 'G03', email: '' });
  const [error, setError] = useState('');

  useEffect(() => {
    if (!sale) return;
    setError('');
    void repos.customer.byId(ctx.companyId, sale.customerId).then((c) => {
      setCustomer(c);
      setForm({ rfc: c?.rfc ?? '', name: c?.name ?? sale.customerName, cfdiUse: 'G03', email: '' });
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
        <label className="field"><span>Correo de facturación</span><input className="text-input" id="invoiceEmail" type="email" placeholder="cliente@correo.mx" value={form.email} onChange={(e) => { setForm({ ...form, email: e.target.value }); setError(''); }} /></label>
      </div>
      {customer?.rfc === '' && <p className="inline-note"><Icon name="i-info" />El cliente no tiene RFC registrado; captúralo para facturar.</p>}
      {error && <p className="login-message" role="alert">{error}</p>}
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
    show(`Factura ${doc.id} cancelada con nota de crédito ${r.creditNote.id}.`);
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
