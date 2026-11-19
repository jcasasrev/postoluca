import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { API_MODE } from '../../api';
import { useBodegas } from './useBodegas';
import { REQUEST_DENIED, useCanRequestTransfer } from './useCanRequestTransfer';
import { norm } from '../../data/seed/helpers';
import { paginate } from '../../domain/pagination';
import { Pagination } from '../../ui/Pagination';
import { repos } from '../../data/repositories';
import type { ProductRecord, TransferDoc, Warehouse } from '../../data/types';
import { can } from '../../domain/permissions';
import { transferStatus, transferTasks, transferTotals } from '../../domain/transfers';
import { formatMoney } from '../../domain/money';
import { useToast } from '../../stores/ui';
import { Icon } from '../../ui/Icon';
import { useSaleContext } from '../venta/useSaleContext';
import { AdjustModal } from './AdjustModal';
import { lastActivity, Transfers, TRANSFER_STATUS, type TransferPanel } from './Transfers';

export function Inventario() {
  const ctx = useSaleContext();
  const show = useToast((s) => s.show);
  const [tab, setTab] = useState<'stock' | 'transfers'>('stock');
  const [warehouse, setWarehouse] = useState<Warehouse>(ctx.branchKey);
  const [lowOnly, setLowOnly] = useState(false);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [transfers, setTransfers] = useState<TransferDoc[]>([]);
  const [adjusting, setAdjusting] = useState<ProductRecord | null>(null);
  const [panel, setPanel] = useState<TransferPanel>(null);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(50);
  const deferredQuery = useDeferredValue(query);

  const load = useCallback(async () => {
    setProducts(await repos.product.list(ctx.companyId));
    setTransfers(await repos.transfer.list(ctx.companyId));
  }, [ctx.companyId]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (tab === 'stock') setPanel(null); }, [tab]);

  const bodegas = useBodegas();
  const own = ctx.user.modality;
  // Con el backend: la que solicita es la bodega con la que inició sesión; la surtidora, una bodega del sistema («KOSU/KOBO»).
  const bodegaLabel = (b: { kosu: string; kobo: string; name: string }) => `${b.kosu} · ${b.name}`;
  const branchName = (k: string) => {
    const hit = bodegas.find((b) => b.code === k);
    if (hit) return bodegaLabel(hit);
    if (API_MODE === 'api' && own && k === ctx.branchKey) {
      const mine = bodegas.find((b) => b.kosu === own.kosu && b.kobo === own.kobo);
      return mine ? bodegaLabel(mine) : `Bodega ${own.kosu}/${own.kobo}`;
    }
    return ctx.company.branches.find((b) => b.key === k)?.name.replace('Sucursal ', '') ?? transfers.find((t) => t.supplier === k)?.supplierName ?? k;
  };
  const whLabel = (w: Warehouse) => (w === 'transit' ? 'En tránsito' : branchName(w));
  // Con ~10 mil artículos, todo lo pesado se calcula una vez por cambio de datos/filtros, no en cada render.
  const items = useMemo(() => products.filter((p) => !p.service), [products]);
  const totals = useMemo(() => {
    const t = { units: { principal: 0, alterno: 0, transit: 0 } as Record<Warehouse, number>, value: { principal: 0, alterno: 0, transit: 0 } as Record<Warehouse, number>, low: 0 };
    for (const p of items) {
      for (const w of ['principal', 'alterno', 'transit'] as const) { t.units[w] += p.stock[w]; t.value[w] += p.stock[w] * p.price; }
      if (p.stock[ctx.branchKey] <= p.min) t.low++;
    }
    return t;
  }, [items, ctx.branchKey]);
  const units = (w: Warehouse) => totals.units[w];
  const rows = useMemo(() => {
    const tokens = norm(deferredQuery).split(/s+/).filter(Boolean);
    return items.filter((p) => {
      if (warehouse === 'transit' ? p.stock.transit <= 0 : lowOnly && p.stock[warehouse] > p.min) return false;
      if (!tokens.length) return true;
      const hay = `${p.nameNorm} ${norm(p.techCode ?? '')}`;
      return tokens.every((t) => hay.includes(t));
    });
  }, [items, warehouse, lowOnly, deferredQuery]);
  const pageRows = useMemo(() => paginate(rows, page, size), [rows, page, size]);
  useEffect(() => setPage(1), [warehouse, lowOnly, deferredQuery, size, ctx.companyId]);
  const lowCount = totals.low;
  const value = totals.value[warehouse];
  const canAdjust = can(ctx.user.role, 'adjust_inventory');
  // Tareas de la sucursal activa: pedidos que le toca surtir o recibir (como el mockup).
  const openTransfers = transferTasks(transfers, ctx.branchKey);
  const canRequest = useCanRequestTransfer();
  const newRequest = () => { setTab('transfers'); setPanel({ mode: 'request' }); };
  const recent = [...transfers].sort((a, b) => lastActivity(b) - lastActivity(a)).slice(0, 3);

  const exportCsv = () => {
    const lines = ['SKU,Producto,Stock,Minimo,Precio publico', ...rows.map((p) => `${p.sku},"${p.name.replace(/"/g, '""')}",${p.stock[warehouse]},${p.min},${(p.price / 100).toFixed(2)}`)];
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url; a.download = `inventario-${ctx.companyId}-${warehouse}.csv`; a.click();
    URL.revokeObjectURL(url);
    show('Inventario exportado a CSV.');
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h2 className="display-md">Inventario</h2>
          <p className="lede">Existencias, pedidos y guías de traslado de {ctx.company?.short}. Cada movimiento conserva su rastro documental.</p>
        </div>
        <div className="page-actions">
          <button className="btn btn-outline" id="exportInventoryBtn" onClick={exportCsv}><Icon name="i-download" />Exportar</button>
          <button className="btn btn-primary" id="newTransferBtn" disabled={!canRequest} title={canRequest ? '' : REQUEST_DENIED} onClick={newRequest}><Icon name="i-plus" />Nuevo pedido</button>
        </div>
      </div>

      <div className="subtabs" role="tablist" aria-label="Vista de inventario">
        <button className={'subtab' + (tab === 'stock' ? ' is-active' : '')} role="tab" aria-selected={tab === 'stock'} onClick={() => setTab('stock')}>Existencias</button>
        <button className={'subtab' + (tab === 'transfers' ? ' is-active' : '')} role="tab" aria-selected={tab === 'transfers'} onClick={() => setTab('transfers')}>
          Pedidos y traslados<span className="subtab-count">{openTransfers}</span>
        </button>
      </div>

      {tab === 'stock' ? (
        <div className="inventory-pane">
          <div className="warehouse-bar" role="tablist" aria-label="Almacenes">
            {(['principal', 'alterno', 'transit'] as const).map((w) => (
              <button key={w} className={'warehouse-tab' + (warehouse === w ? ' is-active' : '')} role="tab" onClick={() => setWarehouse(w)}>
                <span>{whLabel(w)}</span><small>{units(w).toLocaleString('es-MX')} pzas</small>
              </button>
            ))}
          </div>
          <div className="stat-band">
            <div className="stat"><span className="stat-label">Existencias</span><strong className="stat-value" id="invUnits">{units(warehouse).toLocaleString('es-MX')}</strong><span className="stat-meta">piezas en el almacén</span></div>
            <div className="stat"><span className="stat-label">Bajo mínimo</span><strong className="stat-value">{lowCount}</strong><span className="stat-meta">productos por resurtir</span></div>
            <div className="stat"><span className="stat-label">Valor a precio público</span><strong className="stat-value">{formatMoney(value)}</strong><span className="stat-meta">existencias por precio de venta</span></div>
            <div className="stat"><span className="stat-label">Último conteo</span><strong className="stat-value">18 oct</strong><span className="stat-meta">conteo ciego autorizado</span></div>
          </div>
          <div className="inventory-layout">
            <section className="panel">
              <div className="panel-head">
                <div><h3 className="panel-title">Almacén {whLabel(warehouse)}</h3><p className="panel-sub">Stock, mínimo y precio público por producto</p></div>
                <div className="transfer-tools">
                  <label className="search-field inv-search">
                    <Icon name="i-search" />
                    <input id="inventorySearch" type="search" placeholder="Buscar nombre o SKU" autoComplete="off" aria-label="Buscar en inventario" value={query} onChange={(e) => setQuery(e.target.value)} />
                  </label>
                  <label className="check-label"><input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} />Solo bajo mínimo</label>
                </div>
              </div>
              <div className="table-scroll">
                <table className="data-table inventory-table">
                  <thead><tr><th>Producto</th><th>SKU</th><th className="num">Stock</th><th className="num">Mínimo</th><th className="num">Precio público</th><th>Estado</th><th /></tr></thead>
                  <tbody id="inventoryBody">
                    {pageRows.map((p) => {
                      const stock = p.stock[warehouse];
                      const low = warehouse !== 'transit' && stock <= p.min;
                      return (
                        <tr key={p.id} data-sku={p.sku}>
                          <td><strong>{p.name}</strong></td><td className="mono">{p.sku}</td>
                          <td className="num">{stock}</td><td className="num">{p.min}</td><td className="num">{formatMoney(p.price)}</td>
                          <td><span className={'tag ' + (warehouse === 'transit' ? 'info' : low ? 'warn' : 'ok')}>{warehouse === 'transit' ? 'En tránsito' : stock === 0 ? 'Agotado' : low ? 'Bajo mínimo' : 'Normal'}</span></td>
                          <td>{canAdjust && warehouse !== 'transit' && <button className="link-btn" aria-label={`Ajustar ${p.name}`} onClick={() => setAdjusting(p)}>Ajustar</button>}</td>
                        </tr>
                      );
                    })}
                    {rows.length === 0 && <tr><td colSpan={7}><span className="empty-line">Sin productos que mostrar en este almacén.</span></td></tr>}
                  </tbody>
                </table>
              </div>
              <Pagination total={rows.length} page={page} size={size} onPage={setPage} onSize={setSize} />
            </section>
            <div className="inventory-side">
              <section className="panel">
                <div className="panel-head"><div><h3 className="panel-title">Actividad de traslados</h3><p className="panel-sub">Pedidos, surtidos y recepciones</p></div><button className="link-btn" onClick={() => setTab('transfers')}>Ver todos</button></div>
                <div className="transfer-list">
                  {recent.length === 0 && <div className="transfer-list-empty"><span>Sin pedidos registrados</span><small>Crea el primero con «Nuevo pedido».</small></div>}
                  {recent.map((t) => {
                    const st = TRANSFER_STATUS[transferStatus(t)];
                    const totals = transferTotals(t);
                    const progress = totals.shipped ? Math.min(100, Math.round((totals.received / totals.shipped) * 100)) : 0;
                    const detail = !t.transferGuide ? `${totals.requested} piezas solicitadas`
                      : totals.pending ? `${totals.received} de ${totals.shipped} recibidas · ${totals.pending} pendientes` : `${totals.shipped} piezas recibidas`;
                    return (
                      <button key={t.id} type="button" className="transfer-item transfer-item-btn" aria-label={`Abrir ${t.id}`} onClick={() => { setTab('transfers'); setPanel({ mode: 'detail', id: t.id }); }}>
                        <span className="transfer-top"><strong>{t.id}</strong><span className={'tag ' + st.cls}>{st.label}</span></span>
                        <span className="transfer-route">{branchName(t.supplier ?? '')} <Icon name="i-transfer" /> {branchName(t.requester ?? '')}</span>
                        <span className="progress-track"><span style={{ width: `${progress}%` }} /></span>
                        <span className="transfer-route">{detail}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
              <div className="callout"><Icon name="i-alert" /><p>El stock negativo está bloqueado en esta sucursal. Un ajuste requiere motivo y autorización de gerente.</p></div>
            </div>
          </div>
        </div>
      ) : (
        <Transfers transfers={transfers} products={products} reload={load} branchName={branchName} bodegas={bodegas} panel={panel} setPanel={setPanel} />
      )}

      <AdjustModal product={adjusting} warehouse={warehouse} onClose={() => setAdjusting(null)} onDone={load} />
    </>
  );
}
