import { useMemo, useState } from 'react';
import { fulfillTransfer, receiveTransfer, requestTransfer } from '../../data/transferService';
import { norm } from '../../data/seed/helpers';
import type { BranchKey, ProductRecord, TransferDoc } from '../../data/types';
import { can } from '../../domain/permissions';
import { transferReceivedFor, transferStatus, transferTotals, type TransferStatus } from '../../domain/transfers';
import { useToast } from '../../stores/ui';
import { Icon } from '../../ui/Icon';
import { SidePanel } from '../../ui/SidePanel';
import { useSaleContext } from '../venta/useSaleContext';

const STATUS: Record<TransferStatus, { label: string; cls: string }> = {
  solicitud: { label: 'Por surtir', cls: 'warn' }, en_transito: { label: 'En tránsito', cls: 'info' },
  recepcion_parcial: { label: 'Recepción parcial', cls: 'warn' }, recibida: { label: 'Recibida', cls: 'ok' }
};
const FILTERS: Array<['all' | TransferStatus, string]> = [
  ['all', 'Todos'], ['solicitud', 'Por surtir'], ['en_transito', 'En tránsito'], ['recepcion_parcial', 'Parcial'], ['recibida', 'Recibidas']
];
const dateFmt = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
const lastActivity = (t: TransferDoc) =>
  Math.max(new Date(t.createdAt).getTime(), t.transferGuide ? new Date(t.transferGuide.createdAt).getTime() : 0, ...t.receptionGuides.map((g) => new Date(g.createdAt).getTime()));

interface Props {
  transfers: TransferDoc[];
  products: ProductRecord[];
  reload(): Promise<void>;
  branchName(k: string): string;
}

export function Transfers({ transfers, products, reload, branchName }: Props) {
  const ctx = useSaleContext();
  const show = useToast((s) => s.show);
  const [filter, setFilter] = useState<'all' | TransferStatus>('all');
  const [search, setSearch] = useState('');
  const [panel, setPanel] = useState<{ mode: 'request' } | { mode: 'detail' | 'fulfill' | 'receive'; id: string } | null>(null);
  const canManage = can(ctx.user.role, 'manage_transfers');
  const nameOf = (id: string) => products.find((p) => p.id === id)?.name ?? id;

  const sorted = useMemo(() => [...transfers].sort((a, b) => lastActivity(b) - lastActivity(a)), [transfers]);
  const q = norm(search);
  const visible = sorted.filter((t) =>
    (filter === 'all' || transferStatus(t) === filter) &&
    (!q || norm(`${t.id} ${branchName(t.supplier ?? '')} ${branchName(t.requester ?? '')} ${t.lines.map((l) => nameOf(l.productId)).join(' ')}`).includes(q))
  );
  const by = (s: TransferStatus) => transfers.filter((t) => transferStatus(t) === s);
  const piecesToShip = by('solicitud').reduce((s, t) => s + transferTotals(t).requested, 0);
  const piecesPending = [...by('en_transito'), ...by('recepcion_parcial')].reduce((s, t) => s + transferTotals(t).pending, 0);
  const open = by('solicitud').length + by('en_transito').length + by('recepcion_parcial').length;
  const current = panel && panel.mode !== 'request' ? transfers.find((t) => t.id === panel.id) ?? null : null;
  const close = () => setPanel(null);

  return (
    <div className="inventory-pane">
      <div className="stat-band">
        <div className="stat"><span className="stat-label">Pedidos abiertos</span><strong className="stat-value">{open}</strong><span className="stat-meta">{open ? 'documentos activos' : 'sin pedidos activos'}</span></div>
        <div className="stat"><span className="stat-label">Por surtir</span><strong className="stat-value">{piecesToShip}</strong><span className="stat-meta">{by('solicitud').length} pedidos esperando guía</span></div>
        <div className="stat"><span className="stat-label">Pendiente de recibir</span><strong className="stat-value">{piecesPending}</strong><span className="stat-meta">{by('en_transito').length + by('recepcion_parcial').length} recepciones abiertas</span></div>
        <div className="stat"><span className="stat-label">Recibidas</span><strong className="stat-value">{by('recibida').length}</strong><span className="stat-meta">documentos cerrados</span></div>
      </div>

      <section className="panel transfer-docs-panel">
        <div className="panel-head transfer-docs-head">
          <div><h3 className="panel-title">Pedidos y guías</h3><p className="panel-sub">Del pedido a la recepción, sin recapturar partidas</p></div>
          <div className="transfer-tools">
            <div className="payment-filter" role="group" aria-label="Filtrar traslados">
              {FILTERS.map(([k, t]) => <button key={k} type="button" className={filter === k ? 'is-active' : ''} onClick={() => setFilter(k)}>{t}</button>)}
            </div>
            <label className="search-field payment-search">
              <Icon name="i-search" />
              <input id="transferSearch" type="search" placeholder="Folio, bodega o producto" autoComplete="off" aria-label="Buscar pedidos y guías" value={search} onChange={(e) => setSearch(e.target.value)} />
            </label>
            <button className="btn btn-primary btn-sm" id="requestTransferBtn" disabled={!canManage} title={canManage ? '' : 'Requiere permiso de traslados'} onClick={() => setPanel({ mode: 'request' })}><Icon name="i-plus" />Nuevo pedido</button>
          </div>
        </div>
        <div className="transfer-docs-meta">
          <span>{visible.length} {visible.length === 1 ? 'documento' : 'documentos'}</span>
          <span><Icon name="i-info" />La guía hereda las partidas del pedido; la recepción hereda las de la guía.</span>
        </div>
        <div className="table-scroll">
          <table className="data-table transfer-table">
            <thead><tr><th>Documento</th><th>Ruta</th><th className="num">Partidas</th><th className="num">Piezas</th><th>Estado</th><th>Actualizado</th><th /></tr></thead>
            <tbody>
              {visible.map((t) => {
                const st = transferStatus(t);
                const totals = transferTotals(t);
                return (
                  <tr key={t.id} data-transfer={t.id}>
                    <td><strong>{t.id}</strong>{t.transferGuide && <span className="mono"> · {t.transferGuide.id}</span>}</td>
                    <td>{branchName(t.supplier ?? '')} → {branchName(t.requester ?? '')}</td>
                    <td className="num">{t.lines.length}</td>
                    <td className="num">{totals.shipped || totals.requested}</td>
                    <td><span className={'tag ' + STATUS[st].cls}>{STATUS[st].label}</span></td>
                    <td>{dateFmt.format(new Date(lastActivity(t)))}</td>
                    <td><button className="btn btn-outline btn-sm" onClick={() => setPanel({ mode: 'detail', id: t.id })}>Ver</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {visible.length === 0 && (
          <div className="transfer-empty"><strong>Sin documentos en este filtro</strong><span>Cambia el estado o crea un pedido nuevo para comenzar.</span></div>
        )}
      </section>

      <div className="callout transfer-callout"><Icon name="i-info" /><p>El pedido es la única captura de artículos. La guía de traslado y la guía de recepción son copias del documento anterior. Si llega menos mercancía, se registra solo lo recibido y la diferencia queda pendiente en la misma guía.</p></div>

      <RequestPanel open={panel?.mode === 'request'} products={products} branchName={branchName} onClose={close} onCreated={async (id) => { await reload(); show(`Pedido ${id} creado.`); close(); }} />
      <DetailPanel
        open={!!current} mode={(panel as { mode: 'detail' | 'fulfill' | 'receive' } | null)?.mode ?? 'detail'} transfer={current} canManage={canManage}
        nameOf={nameOf} products={products} branchName={branchName} onClose={close}
        onMode={(mode) => current && setPanel({ mode, id: current.id })} onChanged={reload}
      />
    </div>
  );
}

function RequestPanel({ open, products, branchName, onClose, onCreated }: { open: boolean; products: ProductRecord[]; branchName(k: string): string; onClose(): void; onCreated(id: string): Promise<void> }) {
  const ctx = useSaleContext();
  const requester = ctx.branchKey;
  const supplier: BranchKey = requester === 'principal' ? 'alterno' : 'principal';
  const [productId, setProductId] = useState('');
  const [qty, setQty] = useState('1');
  const [lines, setLines] = useState<Array<{ productId: string; requested: number }>>([]);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const items = products.filter((p) => !p.service);

  const add = () => {
    const n = Math.floor(Number(qty));
    if (!productId || !(n > 0)) { setError('Elige un producto y una cantidad mayor a cero.'); return; }
    setLines((l) => (l.some((x) => x.productId === productId) ? l.map((x) => (x.productId === productId ? { ...x, requested: x.requested + n } : x)) : [...l, { productId, requested: n }]));
    setProductId(''); setQty('1'); setError('');
  };

  const create = async () => {
    const r = await requestTransfer({ companyId: ctx.companyId, requester, supplier, lines, note, requestedBy: ctx.user.name });
    if (!r.ok) { setError(r.reason === 'empty' ? 'Agrega al menos una partida al pedido.' : 'La bodega solicitante y surtidora no pueden ser la misma.'); return; }
    setLines([]); setNote('');
    await onCreated(r.transfer.id);
  };

  return (
    <SidePanel
      open={open} onClose={onClose} title="Nuevo pedido de mercancía" sub="Una sola captura para pedido, guía de traslado y recepción."
      footer={<>
        <span className="side-foot-meta">{lines.length} líneas · {lines.reduce((s, l) => s + l.requested, 0)} piezas</span>
        <button className="btn btn-outline" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" id="confirmTransfer" onClick={create}>Crear pedido</button>
      </>}
    >
      <div className="request-route">
        <div><span>Solicita</span><strong>{branchName(requester)}</strong></div>
        <Icon name="i-transfer" />
        <div><span>Surte</span><strong>{branchName(supplier)}</strong></div>
      </div>
      <div className="request-builder">
        <div className="request-builder-head"><span>Partidas del pedido</span><span>{lines.length} líneas</span></div>
        <div className="request-add-row">
          <label className="field"><span>Producto</span>
            <select className="text-input" id="requestProduct" value={productId} onChange={(e) => setProductId(e.target.value)}>
              <option value="">Selecciona un producto</option>
              {items.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
            </select>
          </label>
          <label className="field request-qty-field"><span>Cantidad</span><input className="text-input" id="requestQty" type="number" min="1" step="1" value={qty} onChange={(e) => setQty(e.target.value)} /></label>
          <button className="btn btn-outline request-add-btn" id="addRequestLine" type="button" onClick={add}><Icon name="i-plus" />Agregar</button>
        </div>
        <div className="request-lines">
          {lines.map((l) => (
            <div key={l.productId} className="request-line">
              <strong>{products.find((p) => p.id === l.productId)?.name}</strong><span>{l.requested} pzas</span>
              <button className="ticket-remove" aria-label="Quitar partida" onClick={() => setLines(lines.filter((x) => x.productId !== l.productId))}><Icon name="i-trash" /></button>
            </div>
          ))}
        </div>
      </div>
      <label className="field"><span>Nota para la bodega surtidora</span><textarea className="text-input" rows={2} placeholder="Opcional: prioridad, empaque o indicaciones de entrega" value={note} onChange={(e) => setNote(e.target.value)} /></label>
      {error && <p className="login-message" role="alert">{error}</p>}
      <p className="inline-note"><Icon name="i-info" />La bodega surtidora no puede enviar más de lo que tiene disponible. La recepción puede ser parcial.</p>
    </SidePanel>
  );
}

function DetailPanel({ open, mode, transfer, canManage, nameOf, products, branchName, onClose, onMode, onChanged }: {
  open: boolean; mode: 'detail' | 'fulfill' | 'receive'; transfer: TransferDoc | null; canManage: boolean; nameOf(id: string): string;
  products: ProductRecord[]; branchName(k: string): string; onClose(): void; onMode(m: 'detail' | 'fulfill' | 'receive'): void; onChanged(): Promise<void>;
}) {
  const ctx = useSaleContext();
  const show = useToast((s) => s.show);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  if (!transfer) return <SidePanel open={false} onClose={onClose} title="">{null}</SidePanel>;
  const st = transferStatus(transfer);
  const totals = transferTotals(transfer);
  const supplier = transfer.supplier as BranchKey;
  const stockOf = (id: string) => products.find((p) => p.id === id)?.stock[supplier] ?? 0;
  const defaultQty = (id: string, line: TransferDoc['lines'][number]) =>
    mode === 'fulfill' ? Math.min(line.requested, stockOf(id)) : line.shipped - transferReceivedFor(id, transfer);
  const value = (id: string, line: TransferDoc['lines'][number]) => qty[id] ?? String(defaultQty(id, line));
  const toRecord = () => Object.fromEntries(transfer.lines.map((l) => [l.productId, Math.max(0, Math.floor(Number(value(l.productId, l))) || 0)]));

  const go = (m: 'fulfill' | 'receive') => { setQty({}); setNote(''); setError(''); onMode(m); };

  const confirm = async () => {
    if (mode === 'fulfill') {
      const r = await fulfillTransfer({ companyId: ctx.companyId, id: transfer.id, shipped: toRecord(), shippedBy: ctx.user.name, note });
      if (!r.ok) { setError(r.reason === 'stock' ? `La bodega surtidora no tiene suficiente ${nameOf(r.productId)}.` : r.reason === 'invalid' ? 'Revisa las cantidades: no pueden exceder lo solicitado.' : 'No se pudo generar la guía.'); return; }
      show(`Guía ${r.transfer.transferGuide?.id} generada. Mercancía en tránsito.`);
    } else {
      const r = await receiveTransfer({ companyId: ctx.companyId, id: transfer.id, received: toRecord(), receivedBy: ctx.user.name, note });
      if (!r.ok) { setError(r.reason === 'invalid' ? 'Revisa las cantidades: no pueden exceder lo pendiente de recibir.' : 'No se pudo registrar la recepción.'); return; }
      show(`Recepción ${r.guide.id} registrada.`);
    }
    await onChanged();
    onMode('detail');
  };

  const editing = mode !== 'detail';
  return (
    <SidePanel
      open={open} onClose={onClose}
      title={mode === 'fulfill' ? 'Generar guía de traslado' : mode === 'receive' ? 'Revisar mercancía recibida' : transfer.id}
      sub={`${branchName(transfer.supplier ?? '')} → ${branchName(transfer.requester ?? '')} · ${STATUS[st].label}`}
      footer={editing ? (
        <>
          <button className="btn btn-outline" onClick={() => onMode('detail')}>Volver</button>
          <button className="btn btn-primary" id="confirmTransferAction" onClick={confirm}>{mode === 'fulfill' ? 'Generar guía de traslado' : 'Registrar recepción'}</button>
        </>
      ) : (
        <>
          <button className="btn btn-outline" onClick={onClose}>Cerrar</button>
          {st === 'solicitud' && <button className="btn btn-primary" id="fulfillTransferBtn" disabled={!canManage} onClick={() => go('fulfill')}>Surtir pedido</button>}
          {(st === 'en_transito' || st === 'recepcion_parcial') && <button className="btn btn-primary" id="receiveTransferBtn" disabled={!canManage} onClick={() => go('receive')}>Registrar recepción</button>}
        </>
      )}
    >
      {transfer.note && <p className="inline-note"><Icon name="i-info" />{transfer.note}</p>}
      <table className="data-table">
        <thead><tr><th>Producto</th><th className="num">Pedido</th><th className="num">Surtido</th><th className="num">Recibido</th>{editing && <th className="num">{mode === 'fulfill' ? 'A surtir' : 'A recibir'}</th>}</tr></thead>
        <tbody>
          {transfer.lines.map((l) => (
            <tr key={l.productId}>
              <td>{nameOf(l.productId)}{mode === 'fulfill' && <span className="mono"> · disp. {stockOf(l.productId)}</span>}</td>
              <td className="num">{l.requested}</td><td className="num">{l.shipped}</td><td className="num">{transferReceivedFor(l.productId, transfer)}</td>
              {editing && (
                <td className="num">
                  <input className="count-input" type="number" min="0" step="1" aria-label={`Cantidad de ${nameOf(l.productId)}`} value={value(l.productId, l)} onChange={(e) => { setQty({ ...qty, [l.productId]: e.target.value }); setError(''); }} />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {editing && <label className="field"><span>Observaciones</span><textarea className="text-input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Opcional" /></label>}
      {error && <p className="login-message" role="alert">{error}</p>}
      <div className="reception-summary">
        <div><span>Solicitado</span><strong>{totals.requested}</strong></div>
        <div><span>Surtido</span><strong>{totals.shipped}</strong></div>
        <div><span>Recibido</span><strong>{totals.received}</strong></div>
        <div><span>Pendiente</span><strong>{totals.pending}</strong></div>
      </div>
      {transfer.transferGuide && <p className="inline-note"><Icon name="i-truck" />Guía de traslado {transfer.transferGuide.id}{transfer.receptionGuides.length ? ` · recepciones: ${transfer.receptionGuides.map((g) => g.id).join(', ')}` : ''}</p>}
    </SidePanel>
  );
}
