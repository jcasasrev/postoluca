import { useCallback, useEffect, useState } from 'react';
import { createOp, issueCfdi, receiveOp } from '../../data/intercompanyService';
import { PRODUCT_MAP } from '../../data/productMap';
import { repos } from '../../data/repositories';
import type { Company, ProductRecord } from '../../data/types';
import { mapProduct, opTotals, type IcOp, type IcStatus } from '../../domain/intercompany';
import { can } from '../../domain/permissions';
import { formatMoney } from '../../domain/money';
import { useConnection } from '../../stores/connection';
import { useToast } from '../../stores/ui';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { useSaleContext } from '../venta/useSaleContext';

const STATUS: Record<IcStatus, { label: string; cls: string }> = {
  borrador: { label: 'Borrador', cls: 'muted' }, autorizada: { label: 'Autorizada', cls: 'info' },
  en_transito: { label: 'En tránsito', cls: 'info' }, recibida: { label: 'Recibida', cls: 'ok' }
};
const ERRORS: Record<string, string> = {
  offline: 'La operación intercompany requiere conexión (CFDI y Carta Porte).', not_found: 'Operación inexistente.',
  invalid_state: 'La operación no está en el estado correcto para esta acción.', invalid: 'Revisa las cantidades: no pueden exceder lo pendiente.',
  stock: 'El vendedor no tiene existencias suficientes para surtir.', empty: 'Agrega al menos una partida.',
  same_company: 'El vendedor y el comprador deben ser empresas distintas.', authorization_required: 'Se requiere autorización.',
  unmapped: 'El producto no tiene mapeo en la empresa compradora.'
};

export function Intercompany() {
  const ctx = useSaleContext();
  const show = useToast((s) => s.show);
  const online = useConnection((s) => s.online);
  const [ops, setOps] = useState<IcOp[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [modal, setModal] = useState<'new' | 'receive' | 'cfdi' | null>(null);

  const load = useCallback(async () => {
    setOps((await repos.intercompany.list()).sort((a, b) => b.id.localeCompare(a.id)));
    setCompanies(await repos.company.list());
  }, []);
  useEffect(() => { void load(); }, [load]);

  const allowed = can(ctx.user.role, 'consolidated_report');
  const name = (id: string) => companies.find((c) => c.id === id)?.short ?? id;
  const featured = ops.find((o) => o.id === selected) ?? ops.find((o) => o.status === 'en_transito' || o.status === 'autorizada') ?? ops[0];

  if (!allowed) {
    return (
      <>
        <div className="page-head"><div><h2 className="display-md">Intercompany</h2><p className="lede">Operaciones entre RFC distintos del grupo.</p></div></div>
        <div className="callout locked"><Icon name="i-lock" /><p>La vista de grupo intercompany requiere rol de administrador.</p></div>
      </>
    );
  }

  const issue = async (op: IcOp) => {
    const r = await issueCfdi(op.id);
    if (!r.ok) { show(r.reason === 'stock' ? `${ERRORS.stock} (${r.productId})` : ERRORS[r.reason], 'warn'); return; }
    show(`CFDI ${r.op.cfdi?.uuid} emitido con Carta Porte. Mercancía en tránsito.`);
    await load();
  };

  const totals = featured ? opTotals(featured) : null;
  const steps = featured ? [
    { t: 'Autorizada', s: `${featured.authorizedBy ?? 'Pendiente'}`, done: featured.status !== 'borrador' },
    { t: 'CFDI emitido', s: featured.cfdi ? `UUID ${featured.cfdi.uuid}, Carta Porte incluida` : 'Pendiente de timbrar', done: !!featured.cfdi },
    { t: 'En tránsito', s: totals ? `${totals.shipped} de ${totals.pieces} piezas surtidas` : '', done: featured.status === 'en_transito' || featured.status === 'recibida' },
    { t: 'Recepción', s: totals ? `${totals.received} de ${totals.shipped} recibidas` : 'Recepción parcial permitida', done: featured.status === 'recibida' },
    { t: 'Cierre', s: 'Pago por tesorería, no por caja', done: featured.status === 'recibida' }
  ] : [];
  const currentIdx = steps.findIndex((s) => !s.done);

  return (
    <>
      <div className="page-head">
        <div>
          <h2 className="display-md">Intercompany</h2>
          <p className="lede">Operaciones entre RFC distintos del grupo. Se facturan con CFDI y se eliminan en la consolidación.</p>
        </div>
        <div className="page-actions"><button className="btn btn-primary" id="newIntercompanyBtn" onClick={() => setModal('new')}><Icon name="i-plus" />Nueva operación</button></div>
      </div>

      <div className="intercompany-banner">
        <Icon name="i-swap" />
        <div><strong>{name(ctx.companyId)} vende a la otra empresa del grupo</strong><span>No es una transferencia interna. Genera CFDI, inventario en tránsito y CxC/CxP entre empresas.</span></div>
        <span className="tag tag-group">Vista de grupo</span>
      </div>

      {featured && totals && (
        <div className="operation-card" data-op={featured.id}>
          <div className="operation-main">
            <div className="operation-head">
              <div>
                <p className="operation-id">{featured.id}</p>
                <h3>{name(featured.sellerId)} <Icon name="i-swap" className="swap-inline" /> {name(featured.buyerId)}</h3>
                <p className="operation-sub">{featured.lines.length} líneas, {totals.pieces} piezas · {STATUS[featured.status].label}</p>
              </div>
              <div className="operation-total"><span>Total</span><strong>{formatMoney(totals.total)}</strong></div>
            </div>
            <div className="flow">
              {steps.map((s, i) => (
                <div key={s.t} className={'flow-step' + (s.done ? ' done' : i === currentIdx ? ' current' : '')}>
                  <span className="flow-dot">{s.done && <Icon name="i-check" />}</span>
                  <div><strong>{s.t}</strong><span>{s.s}</span></div>
                </div>
              ))}
            </div>
            <div className="operation-actions">
              <button className="btn btn-outline" id="viewCfdiBtn" disabled={!featured.cfdi} onClick={() => setModal('cfdi')}><Icon name="i-invoice" />Ver CFDI</button>
              {featured.status === 'autorizada' && <button className="btn btn-primary" id="issueCfdiBtn" disabled={!online} onClick={() => issue(featured)}>Emitir CFDI y surtir</button>}
              {featured.status === 'en_transito' && <button className="btn btn-primary" id="receiveBtn" disabled={!online} onClick={() => setModal('receive')}>Recibir mercancía</button>}
            </div>
          </div>
          <aside className="operation-side">
            <div className="op-detail"><span>Mapeo de productos</span><strong>{featured.lines.filter((l) => mapProduct(PRODUCT_MAP, featured.sellerId, l.productId, featured.buyerId)).length} de {featured.lines.length}</strong></div>
            <div className="progress-track"><span style={{ width: '100%' }} /></div>
            <div className="op-detail"><span>Cuentas por cobrar</span><strong>{formatMoney(totals.total)}</strong></div>
            <div className="op-detail"><span>Condición de pago</span><strong>{featured.payment ?? 'Por definir'}</strong></div>
            <div className="op-detail"><span>Inventario en tránsito</span><strong id="opTransit">{totals.pending} piezas</strong></div>
            <div className="op-detail"><span>Moneda</span><strong>MXN</strong></div>
          </aside>
        </div>
      )}

      <section className="panel">
        <div className="panel-head"><div><h3 className="panel-title">Operaciones recientes</h3><p className="panel-sub">Estados y documentos del grupo</p></div></div>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Operación</th><th>Vendedora</th><th>Compradora</th><th className="num">Total</th><th>Estado</th><th>Pago</th></tr></thead>
            <tbody>
              {ops.map((o) => (
                <tr key={o.id} data-ic={o.id} onClick={() => setSelected(o.id)} style={{ cursor: 'pointer' }}>
                  <td><strong>{o.id}</strong></td><td>{name(o.sellerId)}</td><td>{name(o.buyerId)}</td>
                  <td className="num">{formatMoney(opTotals(o).total)}</td>
                  <td><span className={'tag ' + STATUS[o.status].cls}>{STATUS[o.status].label}</span></td><td>{o.payment ?? 'Por definir'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="callout intercompany-note">
        <Icon name="i-alert" />
        <p>El pago se liquida por tesorería. No se permite pagar una operación intercompany con efectivo de caja. Esta operación no aparece en el corte del turno.</p>
      </div>

      <NewOpModal open={modal === 'new'} companies={companies} onClose={() => setModal(null)} onCreated={async (id) => { await load(); setSelected(id); show(`Operación ${id} autorizada.`); setModal(null); }} />
      <ReceiveModal op={modal === 'receive' ? featured ?? null : null} onClose={() => setModal(null)} onDone={load} />
      <Modal open={modal === 'cfdi'} onClose={() => setModal(null)} title="CFDI intercompany" sub={featured?.id}>
        <dl className="detail-list">
          <div><dt>UUID</dt><dd>{featured?.cfdi?.uuid}</dd></div>
          <div><dt>Emisor</dt><dd>{featured ? name(featured.sellerId) : ''}</dd></div>
          <div><dt>Receptor</dt><dd>{featured ? name(featured.buyerId) : ''}</dd></div>
          <div><dt>Complemento</dt><dd>Carta Porte incluida</dd></div>
          <div><dt>Método de pago</dt><dd>{featured?.payment}</dd></div>
        </dl>
      </Modal>
    </>
  );
}

function NewOpModal({ open, companies, onClose, onCreated }: { open: boolean; companies: Company[]; onClose(): void; onCreated(id: string): Promise<void> }) {
  const ctx = useSaleContext();
  const sellerId = ctx.companyId;
  const buyer = companies.find((c) => c.id !== sellerId);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [productId, setProductId] = useState('');
  const [qty, setQty] = useState('1');
  const [payment, setPayment] = useState('Crédito 30 días');
  const [lines, setLines] = useState<Array<{ productId: string; qty: number }>>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setLines([]); setError(''); setProductId(''); setQty('1');
    void repos.product.list(sellerId).then((l) => setProducts(l.filter((p) => !p.service)));
  }, [open, sellerId]);

  const add = () => {
    const n = Math.floor(Number(qty));
    if (!productId || !(n > 0)) { setError('Elige un producto y una cantidad mayor a cero.'); return; }
    setLines((l) => (l.some((x) => x.productId === productId) ? l.map((x) => (x.productId === productId ? { ...x, qty: x.qty + n } : x)) : [...l, { productId, qty: n }]));
    setProductId(''); setQty('1'); setError('');
  };

  const create = async () => {
    if (!buyer) return;
    const r = await createOp({ sellerId, buyerId: buyer.id, lines, authorizedBy: ctx.user.name, payment });
    if (!r.ok) { setError(ERRORS[r.reason] ?? 'No se pudo crear la operación.'); return; }
    await onCreated(r.op.id);
  };

  const mapped = products.filter((p) => buyer && mapProduct(PRODUCT_MAP, sellerId, p.id, buyer.id));
  return (
    <Modal
      open={open} onClose={onClose} title="Nueva operación intercompany" sub={`Vende ${ctx.company?.short} a ${buyer?.short ?? ''} con su lista de precios`}
      footer={<>
        <button className="btn btn-outline" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" id="createIc" onClick={create}>Autorizar operación</button>
      </>}
    >
      <label className="field"><span>Condición de pago</span>
        <select className="text-input" value={payment} onChange={(e) => setPayment(e.target.value)}><option>Crédito 30 días</option><option>Contado</option></select>
      </label>
      <div className="request-add-row">
        <label className="field"><span>Producto (con mapeo en la compradora)</span>
          <select className="text-input" id="icProduct" value={productId} onChange={(e) => setProductId(e.target.value)}>
            <option value="">Selecciona un producto</option>
            {mapped.map((p) => <option key={p.id} value={p.id}>{p.name} · {formatMoney(p.price)}</option>)}
          </select>
        </label>
        <label className="field request-qty-field"><span>Cantidad</span><input className="text-input" id="icQty" type="number" min="1" step="1" value={qty} onChange={(e) => setQty(e.target.value)} /></label>
        <button className="btn btn-outline request-add-btn" id="addIcLine" type="button" onClick={add}><Icon name="i-plus" />Agregar</button>
      </div>
      <div className="request-lines">
        {lines.map((l) => {
          const p = products.find((x) => x.id === l.productId);
          return <div key={l.productId} className="request-line"><strong>{p?.name}</strong><span>{l.qty} × {formatMoney(p?.price ?? 0)}</span>
            <button className="ticket-remove" aria-label="Quitar partida" onClick={() => setLines(lines.filter((x) => x.productId !== l.productId))}><Icon name="i-trash" /></button></div>;
        })}
      </div>
      {error && <p className="login-message" role="alert">{error}</p>}
      <p className="inline-note"><Icon name="i-info" />No se pueden agregar productos sin mapeo. El pago se liquida por tesorería, no por caja.</p>
    </Modal>
  );
}

function ReceiveModal({ op, onClose, onDone }: { op: IcOp | null; onClose(): void; onDone(): Promise<void> }) {
  const ctx = useSaleContext();
  const show = useToast((s) => s.show);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  useEffect(() => { if (op) { setQty({}); setError(''); } }, [op]);
  if (!op) return <Modal open={false} onClose={onClose} title="">{null}</Modal>;

  const pending = (l: IcOp['lines'][number]) => l.shipped - l.received;
  const value = (l: IcOp['lines'][number]) => qty[l.productId] ?? String(pending(l));
  const confirm = async () => {
    const received = Object.fromEntries(op.lines.map((l) => [l.productId, Math.max(0, Math.floor(Number(value(l))) || 0)]));
    const r = await receiveOp(op.id, received, ctx.user.name);
    if (!r.ok) { setError(ERRORS[r.reason]); return; }
    show(r.op.status === 'recibida' ? `${op.id} recibida por completo.` : `Recepción parcial registrada en ${op.id}.`);
    await onDone();
    onClose();
  };

  return (
    <Modal
      open onClose={onClose} title="Recibir mercancía" sub={`${op.id} · registra solo lo que llegó físicamente`}
      footer={<>
        <button className="btn btn-outline" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" id="confirmIcReceive" onClick={confirm}>Registrar recepción</button>
      </>}
    >
      <table className="data-table">
        <thead><tr><th>Producto</th><th className="num">Surtido</th><th className="num">Recibido</th><th className="num">A recibir</th></tr></thead>
        <tbody>
          {op.lines.map((l) => (
            <tr key={l.productId}>
              <td>{l.name}</td><td className="num">{l.shipped}</td><td className="num">{l.received}</td>
              <td className="num"><input className="count-input" type="number" min="0" step="1" aria-label={`Recibir ${l.name}`} value={value(l)} onChange={(e) => { setQty({ ...qty, [l.productId]: e.target.value }); setError(''); }} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      {error && <p className="login-message" role="alert">{error}</p>}
      <p className="inline-note"><Icon name="i-info" />Lo que no llegue permanece pendiente en la guía y no aumenta el inventario.</p>
    </Modal>
  );
}
