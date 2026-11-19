import { useEffect, useMemo, useRef, useState } from 'react';
import type { Bodega } from '../../api/bodegas';
import { API_MODE } from '../../api';
import { printer } from '../../data/printer';
import { GuiasPanel } from './GuiasPanel';
import { REQUEST_DENIED, useCanRequestTransfer } from './useCanRequestTransfer';
import { fulfillTransfer, receiveTransfer, requestTransfer } from '../../data/transferService';
import { norm } from '../../data/seed/helpers';
import type { BranchKey, ProductRecord, TransferDoc } from '../../data/types';
import { can } from '../../domain/permissions';
import {
  canFulfillTransfer, canReceiveTransfer, transferNextStep, transferReceivedFor, transferStatus, transferTotals, type TransferStatus
} from '../../domain/transfers';
import { usePrinter } from '../../stores/printerStatus';
import { useToast } from '../../stores/ui';
import { Icon } from '../../ui/Icon';
import { SidePanel } from '../../ui/SidePanel';
import { useSaleContext } from '../venta/useSaleContext';

export type TransferPanel = { mode: 'request' } | { mode: 'detail' | 'fulfill' | 'receive'; id: string } | null;

export const TRANSFER_STATUS: Record<TransferStatus, { label: string; cls: string }> = {
  solicitud: { label: 'Por surtir', cls: 'warn' }, en_transito: { label: 'En tránsito', cls: 'info' },
  recepcion_parcial: { label: 'Recepción parcial', cls: 'warn' }, recibida: { label: 'Recibida', cls: 'ok' }
};
const STATUS = TRANSFER_STATUS;
const FILTERS: Array<['all' | TransferStatus, string]> = [
  ['all', 'Todos'], ['solicitud', 'Por surtir'], ['en_transito', 'En tránsito'], ['recepcion_parcial', 'Parcial'], ['recibida', 'Recibidas']
];
const dateFmt = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
export const lastActivity = (t: TransferDoc) =>
  Math.max(new Date(t.createdAt).getTime(), t.transferGuide ? new Date(t.transferGuide.createdAt).getTime() : 0, ...t.receptionGuides.map((g) => new Date(g.createdAt).getTime()));
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** El catálogo del backend solo trae las existencias de la sucursal activa: no se puede validar contra otras bodegas. */
const STOCK_KNOWN = API_MODE !== 'api';

interface Props {
  transfers: TransferDoc[];
  products: ProductRecord[];
  reload(): Promise<void>;
  branchName(k: string): string;
  /** Bodegas del sistema (backend); vacío en demostración. */
  bodegas: Bodega[];
  panel: TransferPanel;
  setPanel(p: TransferPanel): void;
}

export function Transfers({ transfers, products, reload, branchName, bodegas, panel, setPanel }: Props) {
  const ctx = useSaleContext();
  const show = useToast((s) => s.show);
  const [filter, setFilter] = useState<'all' | TransferStatus>('all');
  const [search, setSearch] = useState('');
  const canManage = can(ctx.user.role, 'manage_transfers');
  const canRequest = useCanRequestTransfer();
  const me = ctx.branchKey;
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const product = (id: string) => byId.get(id);
  const nameOf = (id: string) => product(id)?.name ?? id;

  const sorted = useMemo(() => [...transfers].sort((a, b) => lastActivity(b) - lastActivity(a)), [transfers]);
  const q = norm(search);
  const searchText = (t: TransferDoc) => norm([
    t.id, t.transferGuide?.id ?? '', ...t.receptionGuides.map((g) => g.id), t.note ?? '', t.requestedBy ?? '',
    branchName(t.supplier ?? ''), branchName(t.requester ?? ''),
    ...t.lines.map((l) => `${nameOf(l.productId)} ${product(l.productId)?.sku ?? l.productId}`)
  ].join(' '));
  const visible = sorted.filter((t) => (filter === 'all' || transferStatus(t) === filter) && (!q || searchText(t).includes(q)));
  const by = (s: TransferStatus) => transfers.filter((t) => transferStatus(t) === s);
  const toFulfill = by('solicitud').filter((t) => canFulfillTransfer(t, me));
  const piecesToShip = toFulfill.reduce((s, t) => s + transferTotals(t).requested, 0);
  const inTransit = [...by('en_transito'), ...by('recepcion_parcial')];
  const piecesPending = inTransit.reduce((s, t) => s + transferTotals(t).pending, 0);
  const open = by('solicitud').length + inTransit.length;
  const pendingPieces = visible.reduce((s, t) => s + (t.transferGuide ? transferTotals(t).pending : 0), 0);
  const current = panel && panel.mode !== 'request' ? transfers.find((t) => t.id === panel.id) ?? null : null;
  const close = () => setPanel(null);

  return (
    <div className="inventory-pane">
      <div className="stat-band">
        <div className="stat"><span className="stat-label">Pedidos abiertos</span><strong className="stat-value">{open}</strong><span className="stat-meta">{open ? 'documentos activos' : 'sin pedidos activos'}</span></div>
        <div className="stat"><span className="stat-label">Por surtir</span><strong className="stat-value">{piecesToShip}</strong><span className="stat-meta">{plural(toFulfill.length, 'pedido', 'pedidos')} para tu sucursal</span></div>
        <div className="stat"><span className="stat-label">Pendiente de recibir</span><strong className="stat-value">{piecesPending}</strong><span className="stat-meta">{plural(inTransit.length, 'recepción abierta', 'recepciones abiertas')}</span></div>
        <div className="stat"><span className="stat-label">Recibidas</span><strong className="stat-value">{by('recibida').length}</strong><span className="stat-meta">documentos cerrados</span></div>
      </div>

      {API_MODE === 'api' && <GuiasPanel kosu={ctx.user.modality?.kosu} />}

      <section className="panel transfer-docs-panel">
        <div className="panel-head transfer-docs-head">
          <div><h3 className="panel-title">Pedidos y guías</h3><p className="panel-sub">Del pedido a la recepción, sin recapturar partidas</p></div>
          <div className="transfer-tools">
            <div className="payment-filter" role="group" aria-label="Filtrar traslados">
              {FILTERS.map(([k, t]) => <button key={k} type="button" className={filter === k ? 'is-active' : ''} onClick={() => setFilter(k)}>{t}</button>)}
            </div>
            <label className="search-field payment-search">
              <Icon name="i-search" />
              <input id="transferSearch" type="search" placeholder="Folio, guía, producto o nota" autoComplete="off" aria-label="Buscar pedidos y guías" value={search} onChange={(e) => setSearch(e.target.value)} />
            </label>
            <button className="btn btn-primary btn-sm" id="requestTransferBtn" disabled={!canRequest} title={canRequest ? '' : REQUEST_DENIED} onClick={() => setPanel({ mode: 'request' })}><Icon name="i-plus" />Nuevo pedido</button>
          </div>
        </div>
        <div className="transfer-docs-meta">
          <span>{plural(visible.length, 'documento', 'documentos')} de {transfers.length} · {plural(pendingPieces, 'pieza pendiente', 'piezas pendientes')}</span>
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
                    <td><strong>{t.id}</strong>{t.transferGuide ? <span className="cell-sub mono">{t.transferGuide.id}</span> : <span className="cell-sub">Guía pendiente</span>}</td>
                    <td>{branchName(t.supplier ?? '')} → {branchName(t.requester ?? '')}<span className="cell-sub">Solicitó {branchName(t.requester ?? '')}</span></td>
                    <td className="num">{t.lines.length}</td>
                    <td className="num">{t.transferGuide ? `${totals.received}/${totals.shipped}` : `${totals.requested} por surtir`}</td>
                    <td><span className={'tag ' + STATUS[st].cls}>{STATUS[st].label}</span></td>
                    <td>{dateFmt.format(new Date(lastActivity(t)))}</td>
                    <td><button className="btn btn-outline btn-sm" aria-label={`Abrir ${t.id}`} onClick={() => setPanel({ mode: 'detail', id: t.id })}>Ver</button></td>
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

      <RequestPanel
        open={panel?.mode === 'request'} products={products} branchName={branchName} bodegas={bodegas} onClose={close}
        onCreated={async (t) => {
          await reload();
          show(`Pedido ${t.id} guardado (queda en cola de sincronización). ${branchName(t.requester ?? '')} espera que ${branchName(t.supplier ?? '')} genere la guía.`);
          close();
        }}
      />
      <DetailPanel
        open={!!current} mode={(panel && panel.mode !== 'request' ? panel.mode : 'detail')} transfer={current} canManage={canManage}
        nameOf={nameOf} products={products} branchName={branchName} onClose={close}
        onMode={(mode) => current && setPanel({ mode, id: current.id })} onChanged={reload}
      />
    </div>
  );
}

interface DraftLine { productId: string; requested: string }

function RequestPanel({ open, products, branchName, bodegas, onClose, onCreated }: {
  open: boolean; products: ProductRecord[]; branchName(k: string): string; bodegas: Bodega[]; onClose(): void; onCreated(t: TransferDoc): Promise<void>;
}) {
  const ctx = useSaleContext();
  const requester = ctx.branchKey;
  // Con el backend la surtidora es cualquier bodega del sistema menos la propia; en demostración, el otro almacén local.
  const own = ctx.user.modality;
  const suppliers: string[] = API_MODE === 'api'
    ? bodegas.filter((b) => !(own && b.kosu === own.kosu && b.kobo === own.kobo)).map((b) => b.code)
    : ctx.company.branches.map((b) => b.key).filter((k) => k !== requester);
  const [supplier, setSupplier] = useState<string>(suppliers[0] ?? '');
  const [search, setSearch] = useState('');
  const [listOpen, setListOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [picked, setPicked] = useState<ProductRecord | null>(null);
  const [qty, setQty] = useState('1');
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const qtyRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setSupplier(suppliers[0] ?? ''); setSearch(''); setListOpen(false); setActive(0); setPicked(null); setQty('1'); setLines([]); setNote(''); setError('');
    setTimeout(() => searchRef.current?.focus(), 60);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, requester, suppliers.length]);

  const avail = (p: ProductRecord) => p.stock[supplier as BranchKey];
  const byId = (id: string) => products.find((p) => p.id === id);

  const results = useMemo(() => {
    const q = norm(search);
    if (!q || picked) return [];
    const rank = (p: ProductRecord) => (norm(p.sku) === q ? 0 : norm(p.sku).startsWith(q) ? 1 : 2);
    const out: ProductRecord[] = [];
    for (const p of products) { if (!p.service && p.nameNorm.includes(q)) out.push(p); if (out.length >= 400) break; }
    return out.sort((a, b) => rank(a) - rank(b)).slice(0, 7);
  }, [products, search, picked]);
  useEffect(() => setActive(0), [results]);

  const isOut = (p: ProductRecord) => STOCK_KNOWN && avail(p) <= 0;
  const pick = (p: ProductRecord) => {
    if (isOut(p)) { setError(`${p.name} no tiene existencia en ${branchName(supplier)}.`); return; }
    setPicked(p); setSearch(`${p.sku} · ${p.name}`); setListOpen(false); setError('');
    setTimeout(() => { qtyRef.current?.focus(); qtyRef.current?.select(); }, 0);
  };
  const clearPick = () => { setPicked(null); setSearch(''); setQty('1'); setTimeout(() => searchRef.current?.focus(), 0); };

  const addProduct = (p: ProductRecord, n: number) => {
    if (!(n > 0)) { setError('Captura una cantidad mayor a cero.'); return; }
    const already = Number(lines.find((l) => l.productId === p.id)?.requested ?? 0);
    if (STOCK_KNOWN && already + n > avail(p)) { setError(`Solo hay ${avail(p)} ${avail(p) === 1 ? 'pieza' : 'piezas'} de ${p.name} en ${branchName(supplier)}.`); return; }
    setLines((l) => (l.some((x) => x.productId === p.id)
      ? l.map((x) => (x.productId === p.id ? { ...x, requested: String(Number(x.requested) + n) } : x))
      : [...l, { productId: p.id, requested: String(n) }]));
    setError(''); clearPick();
  };
  const add = () => {
    if (!picked) { setError('Busca y elige un producto.'); return; }
    addProduct(picked, Math.floor(Number(qty)));
  };

  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setListOpen(true); setActive((i) => Math.min(i + 1, Math.max(0, results.length - 1))); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Escape' && listOpen) { e.stopPropagation(); setListOpen(false); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      if (picked) { add(); return; }
      const q = norm(search);
      const exact = results.find((p) => norm(p.sku) === q);
      if (exact && !isOut(exact)) addProduct(exact, Math.floor(Number(qty)) || 1); // lector de códigos: SKU exacto + Enter
      else if (results[active]) pick(results[active]);
    }
  };

  const lineIssue = (l: DraftLine) => {
    const n = Number(l.requested);
    const p = byId(l.productId);
    if (!(n > 0) || !Number.isInteger(n)) return 'Cantidad inválida';
    if (STOCK_KNOWN && p && n > avail(p)) return `Solo ${avail(p)} disponibles`;
    return '';
  };
  const pieces = lines.reduce((s, l) => s + (Number(l.requested) || 0), 0);
  const hasIssue = lines.some((l) => lineIssue(l));

  const create = async () => {
    if (!supplier) { setError('Elige la bodega que surte el pedido.'); return; }
    if (hasIssue) { setError('Corrige las partidas marcadas antes de crear el pedido.'); return; }
    const r = await requestTransfer({
      companyId: ctx.companyId, requester, supplier, supplierName: bodegas.find((b) => b.code === supplier)?.name, note, requestedBy: ctx.user.name, requesterCode: ctx.user.username, checkStock: STOCK_KNOWN,
      lines: lines.map((l) => ({ productId: l.productId, requested: Math.floor(Number(l.requested)) }))
    });
    if (!r.ok) {
      setError(r.reason === 'empty' ? 'Agrega al menos una partida al pedido.'
        : r.reason === 'stock' ? `Solo hay ${r.available} ${r.available === 1 ? 'pieza' : 'piezas'} de ${byId(r.productId)?.name ?? r.productId} en ${branchName(supplier)}.`
        : 'La bodega solicitante y surtidora no pueden ser la misma.');
      return;
    }
    await onCreated(r.transfer);
  };

  return (
    <SidePanel
      open={open} onClose={onClose} title="Nuevo pedido de mercancía" sub="Una sola captura para pedido, guía de traslado y recepción."
      footer={<>
        <span className="side-foot-meta">{plural(lines.length, 'línea', 'líneas')} · {plural(pieces, 'pieza', 'piezas')}</span>
        <button className="btn btn-outline" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" id="confirmTransfer" onClick={() => void create()}>Crear pedido</button>
      </>}
    >
      <div className="request-route">
        <div><span>Solicita</span><strong>{branchName(requester)}</strong></div>
        <Icon name="i-transfer" />
        <div>
          <span>Surte</span>
          <select id="requestSupplier" aria-label="Bodega surtidora" value={supplier} onChange={(e) => { setSupplier(e.target.value); setLines([]); setError(''); }}>
            {suppliers.length === 0 && <option value="">Sin lista de bodegas (requiere conexión)</option>}
            {suppliers.map((k) => <option key={k} value={k}>{branchName(k)}</option>)}
          </select>
        </div>
      </div>

      <div className="request-builder">
        <div className="request-builder-head"><span>Partidas del pedido</span><span>{plural(lines.length, 'línea', 'líneas')}</span></div>
        <div className="request-add-row">
          <div className="request-product-field">
            <label className="field" htmlFor="requestProductSearch"><span>Código o producto</span>
              <span className="product-lookup">
                <Icon name="i-search" />
                <input
                  ref={searchRef} className="text-input" id="requestProductSearch" type="search" placeholder="Escanea o escribe código / nombre"
                  autoComplete="off" spellCheck={false} role="combobox" aria-autocomplete="list" aria-controls="requestProductResults" aria-expanded={listOpen && !!search && !picked}
                  value={search} onChange={(e) => { setSearch(e.target.value); setPicked(null); setListOpen(true); setError(''); }}
                  onFocus={() => setListOpen(true)} onKeyDown={onSearchKey}
                />
              </span>
            </label>
          </div>
          <label className="field request-qty-field"><span>Cantidad</span>
            <input ref={qtyRef} className="text-input" id="requestQty" type="number" min="1" step="1" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
          </label>
          <button className="btn btn-outline request-add-btn" id="addRequestLine" type="button" onClick={add}><Icon name="i-plus" />Agregar</button>
          {listOpen && !!search && !picked && (
            <div className="product-results" id="requestProductResults" role="listbox" aria-label="Productos encontrados">
              {results.length === 0 && <div className="lookup-empty"><strong>Sin coincidencias</strong><span>Prueba con otro código o nombre.</span></div>}
              {results.map((p, i) => (
                <button key={p.id} type="button" role="option" aria-selected={i === active} disabled={isOut(p)}
                  className={'lookup-result' + (i === active ? ' is-active' : '') + (isOut(p) ? ' is-out' : '')}
                  onMouseDown={(e) => e.preventDefault()} onClick={() => pick(p)} onMouseEnter={() => setActive(i)}>
                  <span className="lookup-code">{p.sku}</span>
                  <span className="lookup-copy"><strong>{p.name}</strong><small>{p.family}</small></span>
                  {STOCK_KNOWN && <span className="lookup-stock">{isOut(p) ? 'Sin existencia' : `${avail(p)} disp.`}</span>}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="request-lines" id="requestLines">
          {lines.length === 0 && (
            <div className="request-lines-empty"><Icon name="i-box" /><div><strong>Sin partidas todavía</strong><span>Escanea o busca un producto para armar el pedido.</span></div></div>
          )}
          {lines.map((l) => {
            const p = byId(l.productId);
            const issue = lineIssue(l);
            return (
              <div key={l.productId} className={'request-line' + (issue ? ' has-issue' : '')}>
                <span className="request-line-marker"><Icon name="i-box" /></span>
                <span className="request-line-copy">
                  <strong>{p?.name ?? l.productId}</strong>
                  <span>{p?.sku}{STOCK_KNOWN && p ? ` · ${avail(p)} disponibles en ${branchName(supplier)}` : ''}</span>
                  {issue && <small>{issue}</small>}
                </span>
                <label className="request-line-qty"><span>Piezas</span>
                  <input type="number" min="1" step="1" inputMode="numeric" aria-label={`Piezas de ${p?.name ?? l.productId}`} value={l.requested}
                    onChange={(e) => setLines(lines.map((x) => (x.productId === l.productId ? { ...x, requested: e.target.value } : x)))} />
                </label>
                <button className="icon-btn request-line-remove" type="button" aria-label={`Quitar ${p?.name ?? l.productId}`} onClick={() => setLines(lines.filter((x) => x.productId !== l.productId))}><Icon name="i-trash" /></button>
              </div>
            );
          })}
        </div>
      </div>

      <label className="field"><span>Nota para la bodega surtidora</span><textarea className="text-input" rows={2} placeholder="Opcional: prioridad, empaque o indicaciones de entrega" value={note} onChange={(e) => setNote(e.target.value)} /></label>
      {error && <p className="login-message" role="alert">{error}</p>}

      <div className="flow flow-compact">
        <div className="flow-step current"><span className="flow-dot" /><div><strong>Pedido</strong><span>Captura única de partidas</span></div></div>
        <div className="flow-step"><span className="flow-dot" /><div><strong>Guía de traslado</strong><span>Copia del pedido</span></div></div>
        <div className="flow-step"><span className="flow-dot" /><div><strong>Recepción</strong><span>Copia de la guía</span></div></div>
        <div className="flow-step"><span className="flow-dot" /><div><strong>Cierre</strong><span>Sin diferencias</span></div></div>
      </div>
      <p className="inline-note"><Icon name="i-info" />La bodega surtidora no puede enviar más de lo que tiene disponible. La recepción puede ser parcial.</p>
    </SidePanel>
  );
}

function Stepper({ value, max, label, onChange }: { value: string; max: number; label: string; onChange(v: string): void }) {
  const n = Math.max(0, Math.floor(Number(value)) || 0);
  const set = (v: number) => onChange(String(Math.min(max, Math.max(0, v))));
  return (
    <span className="fulfill-stepper">
      <button type="button" className="fulfill-step" aria-label="Restar una pieza" disabled={n <= 0} onClick={() => set(n - 1)}><Icon name="i-minus" /></button>
      <input className="fulfill-qty" type="number" min="0" max={max} step="1" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />
      <button type="button" className="fulfill-step" aria-label="Sumar una pieza" disabled={n >= max} onClick={() => set(n + 1)}><Icon name="i-plus" /></button>
    </span>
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

  const me = ctx.branchKey;
  const st = transferStatus(transfer);
  const totals = transferTotals(transfer);
  const guide = transfer.transferGuide;
  const supplier = transfer.supplier as BranchKey;
  const mayFulfill = canManage && canFulfillTransfer(transfer, me);
  const mayReceive = canManage && canReceiveTransfer(transfer, me);
  const product = (id: string) => products.find((p) => p.id === id);
  const stockOf = (id: string) => product(id)?.stock[supplier] ?? 0;
  const maxFor = (id: string, line: TransferDoc['lines'][number]) =>
    mode === 'fulfill' ? Math.min(line.requested, stockOf(id)) : line.shipped - transferReceivedFor(id, transfer);
  const value = (id: string, line: TransferDoc['lines'][number]) => qty[id] ?? String(maxFor(id, line));
  const toRecord = () => Object.fromEntries(transfer.lines.map((l) => [l.productId, Math.max(0, Math.floor(Number(value(l.productId, l))) || 0)]));
  const now = Object.values(toRecord()).reduce((s, n) => s + n, 0);

  const go = (m: 'fulfill' | 'receive') => { setQty({}); setNote(''); setError(''); onMode(m); };

  const confirm = async () => {
    if (mode === 'fulfill') {
      const r = await fulfillTransfer({ companyId: ctx.companyId, id: transfer.id, shipped: toRecord(), shippedBy: ctx.user.name, note });
      if (!r.ok) { setError(r.reason === 'stock' ? `La bodega surtidora no tiene suficiente ${nameOf(r.productId)}.` : r.reason === 'invalid' ? 'Revisa las cantidades: no pueden exceder lo solicitado y debes surtir al menos una pieza.' : 'No se pudo generar la guía.'); return; }
      show(`Guía ${r.transfer.transferGuide?.id} generada. Mercancía en tránsito.`);
    } else {
      const r = await receiveTransfer({ companyId: ctx.companyId, id: transfer.id, received: toRecord(), receivedBy: ctx.user.name, note });
      if (!r.ok) { setError(r.reason === 'invalid' ? 'Revisa las cantidades: no pueden exceder lo pendiente de recibir y debes recibir al menos una pieza.' : 'No se pudo registrar la recepción.'); return; }
      show(`Recepción ${r.guide.id} registrada.`);
    }
    await onChanged();
    onMode('detail');
  };

  const print = async () => {
    const cols = usePrinter.getState().columns;
    const rule = '-'.repeat(cols);
    const lines = [
      `${ctx.company.legal}`, `${guide ? 'TRASLADO' : 'PEDIDO'} ${transfer.id}${guide ? ` / ${guide.id}` : ''}`,
      `${branchName(transfer.supplier ?? '')} -> ${branchName(transfer.requester ?? '')}`, `Estado: ${STATUS[st].label}`, rule,
      ...transfer.lines.map((l) => `${l.requested} x ${nameOf(l.productId)}`.slice(0, cols)), rule,
      `Pedido ${totals.requested}  Enviado ${totals.shipped}  Recibido ${totals.received}`
    ];
    const r = await printer.print(lines);
    show(r.ok ? `${transfer.id} enviado a la impresora.` : r.queued ? 'Impresora no disponible: documento en cola.' : `No se pudo imprimir: ${r.error ?? 'error'}`, r.ok ? undefined : 'warn');
  };

  const editing = mode !== 'detail';
  const faltante = mode === 'fulfill' ? totals.requested - now : 0;
  const chain: Array<{ key: string; icon: string; title: string; text: string; small?: string; tag: string; tagCls: string; pending?: boolean }> = [
    { key: 'ped', icon: 'i-receipt', title: transfer.id, text: `Pedido original · ${totals.requested} piezas`, small: `${transfer.requestedBy ?? ''} · ${dateFmt.format(new Date(transfer.createdAt))}`, tag: 'Original', tagCls: 'muted' }
  ];
  if (guide) {
    chain.push({ key: 'gt', icon: 'i-truck', title: guide.id, text: `Copia de ${transfer.id} · ${totals.shipped} piezas`, small: `${guide.shippedBy ?? ''} · ${dateFmt.format(new Date(guide.createdAt))}`, tag: 'Copia', tagCls: 'info' });
    for (const g of transfer.receptionGuides) {
      chain.push({ key: g.id, icon: 'i-box', title: g.id, text: `Copia de ${guide.id} · ${g.lines.reduce((s, l) => s + l.qty, 0)} piezas recibidas`, small: `${g.receivedBy ?? ''} · ${dateFmt.format(new Date(g.createdAt))}`, tag: 'Recibida', tagCls: 'ok' });
    }
    if (totals.pending > 0) chain.push({ key: 'pend', icon: 'i-clock', title: 'Recepción pendiente', text: `${totals.pending} piezas siguen en la guía ${guide.id}`, small: 'La bodega solicitante debe revisar la mercancía restante.', tag: 'Pendiente', tagCls: 'warn', pending: true });
  } else {
    chain.push({ key: 'gt', icon: 'i-truck', title: 'Guía de traslado', text: 'Se genera al surtir el pedido', small: 'La guía hereda automáticamente estas partidas.', tag: 'Pendiente', tagCls: 'muted', pending: true });
  }
  const lastReception = transfer.receptionGuides.at(-1);

  return (
    <SidePanel
      open={open} onClose={onClose}
      title={mode === 'fulfill' ? 'Generar guía de traslado' : mode === 'receive' ? 'Revisar mercancía recibida' : transfer.id}
      sub={mode === 'detail' ? `${branchName(transfer.requester ?? '')} solicitó a ${branchName(transfer.supplier ?? '')}` : `${transfer.id} · ${branchName(transfer.supplier ?? '')} → ${branchName(transfer.requester ?? '')}`}
      footer={editing ? (
        <>
          <button className="btn btn-outline" onClick={() => onMode('detail')}>Volver</button>
          <button className="btn btn-primary" id="confirmTransferAction" onClick={() => void confirm()}>{mode === 'fulfill' ? 'Generar guía de traslado' : 'Registrar recepción'}</button>
        </>
      ) : (
        <>
          <button className="btn btn-outline" onClick={onClose}>Cerrar</button>
          <button className="btn btn-outline" id="printTransferBtn" onClick={() => void print()}><Icon name="i-printer" />Imprimir</button>
          {mayFulfill && <button className="btn btn-primary" id="fulfillTransferBtn" onClick={() => go('fulfill')}>Surtir pedido</button>}
          {mayReceive && <button className="btn btn-primary" id="receiveTransferBtn" onClick={() => go('receive')}>Registrar recepción</button>}
        </>
      )}
    >
      {mode === 'detail' && (
        <>
          <div className="doc-route">
            <div><span>Surtidora</span><strong>{branchName(transfer.supplier ?? '')}</strong><small>Origen</small></div>
            <span className="doc-route-arrow"><Icon name="i-transfer" /></span>
            <div><span>Solicitante</span><strong>{branchName(transfer.requester ?? '')}</strong><small>Destino</small></div>
            <span className={'tag ' + STATUS[st].cls}>{STATUS[st].label}</span>
          </div>
          <div className="doc-summary">
            <div><span>Pedido</span><strong>{totals.requested}</strong><small>piezas</small></div>
            <div><span>Enviado</span><strong>{totals.shipped}</strong><small>piezas</small></div>
            <div><span>Recibido</span><strong>{totals.received}</strong><small>piezas</small></div>
            <div className={!guide || totals.pending ? 'is-pending' : 'is-ok'}><span>{guide ? 'Pendiente' : 'Por surtir'}</span><strong>{guide ? totals.pending : totals.requested}</strong><small>piezas</small></div>
          </div>
          <div className="doc-section-head"><span>Documentos encadenados</span><span>Sin recaptura</span></div>
          <div className="doc-chain">
            {chain.map((c, i) => (
              <div key={c.key}>
                {i > 0 && <span className="doc-chain-line" />}
                <div className={'doc-chain-item' + (c.pending ? ' is-pending' : '')}>
                  <span className="doc-type"><Icon name={c.icon} /></span>
                  <div className="doc-chain-copy"><strong>{c.title}</strong><span>{c.text}</span>{c.small && <small>{c.small}</small>}</div>
                  <span className={'tag ' + c.tagCls}>{c.tag}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="doc-section-head"><span>Partidas</span><span>{plural(transfer.lines.length, 'producto', 'productos')}</span></div>
          <div className="table-scroll">
            <table className="data-table doc-lines-table">
              <thead><tr><th>Producto</th><th className="num">Pedido</th><th className="num">Enviado</th><th className="num">Recibido</th><th className="num">Pendiente</th></tr></thead>
              <tbody>
                {transfer.lines.map((l) => {
                  const rec = transferReceivedFor(l.productId, transfer);
                  const pend = l.shipped - rec;
                  return (
                    <tr key={l.productId}>
                      <td><span className="cell-title">{nameOf(l.productId)}</span><span className="cell-sub">{product(l.productId)?.sku ?? l.productId}</span></td>
                      <td className="num">{l.requested}</td><td className="num">{guide ? l.shipped : '—'}</td><td className="num">{guide ? rec : '—'}</td>
                      <td className={'num' + (guide && pend > 0 ? ' doc-pending-cell' : '')}>{guide ? pend : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {(transfer.note || guide?.note || lastReception?.note) && (
            <div className="doc-notes">
              {transfer.note && <div><span>Nota del pedido</span><p>{transfer.note}</p></div>}
              {guide?.note && <div><span>Nota de la guía</span><p>{guide.note}</p></div>}
              {lastReception?.note && <div><span>Observación de recepción</span><p>{lastReception.note}</p></div>}
            </div>
          )}
          <div className="doc-next"><Icon name={st === 'solicitud' ? 'i-info' : 'i-alert'} /><p>{transferNextStep(transfer, me)}</p></div>
        </>
      )}

      {editing && (
        <>
          <div className={mode === 'fulfill' ? 'fulfill-summary' : 'reception-summary'}>
            {mode === 'fulfill' ? (
              <>
                <div><span>Pedido</span><strong>{totals.requested}</strong><small>piezas</small></div>
                <div><span>A enviar</span><strong className={'fulfill-ship-total' + (faltante > 0 ? ' is-partial' : '')}>{now}</strong><small>piezas</small></div>
                <div><span>Faltante</span><strong>{Math.max(0, faltante)}</strong><small>quedará sin surtir</small></div>
              </>
            ) : (
              <>
                <div><span>Recibiendo ahora</span><strong>{now}</strong><small>piezas</small></div>
                <div><span>Quedará pendiente</span><strong>{Math.max(0, totals.pending - now)}</strong><small>en la guía</small></div>
                <div><span>Ya recibido</span><strong>{totals.received}</strong><small>piezas</small></div>
              </>
            )}
          </div>
          {mode === 'fulfill' && faltante > 0 && <p className="inline-note"><Icon name="i-alert" />Se enviará menos de lo pedido: la bodega surtidora no tiene suficiente o capturaste menos piezas. El faltante no se vuelve a surtir en esta guía.</p>}
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Producto</th><th className="num">Pedido</th><th className="num">{mode === 'fulfill' ? 'Disponible' : 'Pendiente'}</th><th className="num">{mode === 'fulfill' ? 'A enviar' : 'A recibir'}</th></tr></thead>
              <tbody>
                {transfer.lines.map((l) => {
                  const max = maxFor(l.productId, l);
                  return (
                    <tr key={l.productId}>
                      <td><span className="cell-title">{nameOf(l.productId)}</span><span className="cell-sub">{product(l.productId)?.sku ?? l.productId}</span></td>
                      <td className="num">{l.requested}</td>
                      <td className="num">{mode === 'fulfill' ? stockOf(l.productId) : l.shipped - transferReceivedFor(l.productId, transfer)}</td>
                      <td className="num"><Stepper value={value(l.productId, l)} max={Math.max(0, max)} label={`Cantidad de ${nameOf(l.productId)}`} onChange={(v) => { setQty({ ...qty, [l.productId]: v }); setError(''); }} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <label className="field"><span>Observaciones</span><textarea className="text-input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Opcional" /></label>
        </>
      )}
      {error && <p className="login-message" role="alert">{error}</p>}
    </SidePanel>
  );
}
