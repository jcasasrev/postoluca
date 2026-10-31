import { useCallback, useEffect, useState } from 'react';
import { repos } from '../../data/repositories';
import type { ProductRecord, TransferDoc, Warehouse } from '../../data/types';
import { can } from '../../domain/permissions';
import { formatMoney } from '../../domain/money';
import { useToast } from '../../stores/ui';
import { Icon } from '../../ui/Icon';
import { useSaleContext } from '../venta/useSaleContext';
import { AdjustModal } from './AdjustModal';
import { Transfers } from './Transfers';

const cost = (p: ProductRecord) => Math.round(p.price * 0.62);

export function Inventario() {
  const ctx = useSaleContext();
  const show = useToast((s) => s.show);
  const [tab, setTab] = useState<'stock' | 'transfers'>('stock');
  const [warehouse, setWarehouse] = useState<Warehouse>(ctx.branchKey);
  const [lowOnly, setLowOnly] = useState(false);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [transfers, setTransfers] = useState<TransferDoc[]>([]);
  const [adjusting, setAdjusting] = useState<ProductRecord | null>(null);

  const load = useCallback(async () => {
    setProducts(await repos.product.list(ctx.companyId));
    setTransfers(await repos.transfer.list(ctx.companyId));
  }, [ctx.companyId]);
  useEffect(() => { void load(); }, [load]);

  const branchName = (k: string) => ctx.company.branches.find((b) => b.key === k)?.name.replace('Sucursal ', '') ?? k;
  const whLabel = (w: Warehouse) => (w === 'transit' ? 'En tránsito' : branchName(w));
  const items = products.filter((p) => !p.service);
  const units = (w: Warehouse) => items.reduce((s, p) => s + p.stock[w], 0);
  const isLow = (p: ProductRecord) => p.stock[warehouse] <= p.min;
  const rows = items.filter((p) => (warehouse === 'transit' ? p.stock.transit > 0 : !lowOnly || isLow(p)));
  const lowCount = items.filter((p) => p.stock[ctx.branchKey] <= p.min).length;
  const value = items.reduce((s, p) => s + p.stock[warehouse] * cost(p), 0);
  const canAdjust = can(ctx.user.role, 'adjust_inventory');
  const openTransfers = transfers.filter((t) => t.transferGuide === null || t.receptionGuides.length === 0).length;

  const exportCsv = () => {
    const lines = ['SKU,Producto,Stock,Minimo,Costo', ...rows.map((p) => `${p.sku},"${p.name.replace(/"/g, '""')}",${p.stock[warehouse]},${p.min},${(cost(p) / 100).toFixed(2)}`)];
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
          <button className="btn btn-primary" id="newTransferBtn" onClick={() => setTab('transfers')}><Icon name="i-plus" />Nuevo pedido</button>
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
            <div className="stat"><span className="stat-label">Valor al costo</span><strong className="stat-value">{formatMoney(value)}</strong><span className="stat-meta">costo promedio ponderado</span></div>
            <div className="stat"><span className="stat-label">Último conteo</span><strong className="stat-value">18 oct</strong><span className="stat-meta">conteo ciego autorizado</span></div>
          </div>
          <div className="inventory-layout">
            <section className="panel">
              <div className="panel-head">
                <div><h3 className="panel-title">Almacén {whLabel(warehouse)}</h3><p className="panel-sub">Stock, mínimo y costo por producto</p></div>
                <label className="check-label"><input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} />Solo bajo mínimo</label>
              </div>
              <div className="table-scroll">
                <table className="data-table inventory-table">
                  <thead><tr><th>Producto</th><th>SKU</th><th className="num">Stock</th><th className="num">Mínimo</th><th className="num">Costo</th><th>Estado</th><th /></tr></thead>
                  <tbody id="inventoryBody">
                    {rows.map((p) => {
                      const stock = p.stock[warehouse];
                      const low = warehouse !== 'transit' && stock <= p.min;
                      return (
                        <tr key={p.id} data-sku={p.sku}>
                          <td><strong>{p.name}</strong></td><td className="mono">{p.sku}</td>
                          <td className="num">{stock}</td><td className="num">{p.min}</td><td className="num">{formatMoney(cost(p))}</td>
                          <td><span className={'tag ' + (warehouse === 'transit' ? 'info' : low ? 'warn' : 'ok')}>{warehouse === 'transit' ? 'En tránsito' : stock === 0 ? 'Agotado' : low ? 'Bajo mínimo' : 'Normal'}</span></td>
                          <td>{canAdjust && warehouse !== 'transit' && <button className="link-btn" aria-label={`Ajustar ${p.name}`} onClick={() => setAdjusting(p)}>Ajustar</button>}</td>
                        </tr>
                      );
                    })}
                    {rows.length === 0 && <tr><td colSpan={7}><span className="empty-line">Sin productos que mostrar en este almacén.</span></td></tr>}
                  </tbody>
                </table>
              </div>
            </section>
            <div className="inventory-side">
              <section className="panel">
                <div className="panel-head"><div><h3 className="panel-title">Actividad de traslados</h3><p className="panel-sub">Pedidos, surtidos y recepciones</p></div><button className="link-btn" onClick={() => setTab('transfers')}>Ver todos</button></div>
                <div className="transfer-list">
                  {transfers.slice(0, 4).map((t) => (
                    <div key={t.id} className="transfer-item"><strong>{t.id}</strong><span>{branchName(t.supplier ?? '')} → {branchName(t.requester ?? '')}</span></div>
                  ))}
                </div>
              </section>
              <div className="callout"><Icon name="i-alert" /><p>El stock negativo está bloqueado en esta sucursal. Un ajuste requiere motivo y autorización de gerente.</p></div>
            </div>
          </div>
        </div>
      ) : (
        <Transfers transfers={transfers} products={products} reload={load} branchName={branchName} />
      )}

      <AdjustModal product={adjusting} warehouse={warehouse} onClose={() => setAdjusting(null)} onDone={load} />
    </>
  );
}
