import { useEffect, useMemo, useState } from 'react';
import { repos } from '../../data/repositories';
import { DAILY_HISTORY } from '../../data/seed/history';
import type { ProductRecord, Sale } from '../../data/types';
import { eliminationFor } from '../../domain/intercompany';
import { formatMoney } from '../../domain/money';
import { can } from '../../domain/permissions';
import { dailySeries, dayKey, exportCsv, filterSales, salesByPayment, summarize, topProducts } from '../../domain/reports';
import { useToast, useUi } from '../../stores/ui';
import { Icon } from '../../ui/Icon';
import { useSaleContext } from '../venta/useSaleContext';

const MIX = [
  ['cash', 'Efectivo', '#C25E00'], ['card', 'Tarjeta', '#F2A65A'], ['transfer', 'Transferencia', '#F6CFA0'], ['credit', 'Crédito', '#B97A12'], ['voucher', 'Saldo a favor', '#8A8A8A'],
  ['caja', 'Por cobrar en caja', '#5B6B85']
] as const;

const compact = (cents: number) => {
  const p = cents / 100;
  return p >= 1000 ? '$' + (p / 1000 >= 10 ? Math.round(p / 1000) : (p / 1000).toFixed(1).replace('.0', '')) + 'k' : '$' + Math.round(p);
};

function Chart({ values }: { values: number[] }) {
  const W = 760, H = 260, L = 48, R = 12, T = 16, B = 28;
  const pw = W - L - R, ph = H - T - B;
  const max = Math.max(...values, 1);
  const niceMax = Math.ceil(max / 500000) * 500000 || 500000;
  const band = pw / values.length;
  const bw = Math.min(24, band * 0.52);
  const prev = values.slice(0, -1);
  const avg = prev.length ? Math.round(prev.reduce((s, v) => s + v, 0) / prev.length) : 0;
  const avgY = T + ph - (avg / niceMax) * ph;
  const days = values.map((_, i) => new Date(Date.now() - (values.length - 1 - i) * 86400000));
  return (
    <svg id="salesChart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Gráfica de ventas de los últimos 14 días">
      {[0, 1, 2, 3, 4].map((i) => {
        const y = T + ph - (ph * i) / 4;
        return (
          <g key={i}>
            <line x1={L} x2={W - R} y1={y} y2={y} stroke="#EDE4D8" strokeDasharray={i === 0 ? '0' : '3 4'} />
            <text x={L - 8} y={y + 3} textAnchor="end" fontSize="8.5" fill="#8A7B6A" fontFamily="Archivo, sans-serif">{compact((niceMax / 4) * i)}</text>
          </g>
        );
      })}
      {values.map((v, i) => {
        const x = L + band * i + band / 2;
        const h = Math.max(1, (v / niceMax) * ph);
        const today = i === values.length - 1;
        return (
          <g key={i}>
            <rect x={x - bw / 2} y={T + ph - h} width={bw} height={h} rx={2} fill={today ? '#C25E00' : '#F2D3B0'} tabIndex={0}>
              <title>{`${new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' }).format(days[i])}: ${formatMoney(v)}`}</title>
            </rect>
            <text x={x} y={H - 8} textAnchor="middle" fontSize="8.5" fontFamily="Archivo, sans-serif" fill={today ? '#C25E00' : '#8A7B6A'} fontWeight={today ? 600 : 400}>{days[i].getDate()}</text>
          </g>
        );
      })}
      <line x1={L} x2={W - R} y1={avgY} y2={avgY} stroke="#A77624" strokeWidth={1.2} strokeDasharray="4 4" />
    </svg>
  );
}

export function Reportes() {
  const ctx = useSaleContext();
  const show = useToast((s) => s.show);
  const setView = useUi((s) => s.setView);
  const [sales, setSales] = useState<Sale[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [consolidated, setConsolidated] = useState<{ groups: Array<{ rfc: string; name: string; total: number; tickets: number }>; intercompany: number } | null>(null);
  const canConsolidate = can(ctx.user.role, 'consolidated_report');
  const day = dayKey(new Date().toISOString());

  useEffect(() => {
    void repos.sale.list(ctx.companyId).then(setSales);
    void repos.product.list(ctx.companyId).then(setProducts);
  }, [ctx.companyId]);

  const today = useMemo(() => filterSales(sales, { companyId: ctx.companyId, branch: ctx.branchKey, day }), [sales, ctx.companyId, ctx.branchKey, day]);
  const sum = summarize(today);
  const mix = salesByPayment(today);
  const mixTotal = mix.cash + mix.card + mix.transfer + mix.credit + mix.voucher + mix.caja;
  const top = topProducts(today, 4);
  const series = dailySeries(sum.total, DAILY_HISTORY[`${ctx.companyId}:${ctx.branchKey}`] ?? []);
  const low = products.filter((p) => !p.service && p.stock[ctx.branchKey] <= p.min);
  const prevAvg = series.slice(0, -1).reduce((s, v) => s + v, 0) / Math.max(1, series.length - 1);

  const exportReport = () => {
    const rows = [['Folio', 'Cliente', 'Forma de pago', 'Estado', 'Total'], ...today.map((s) => [s.id, s.customerName, s.methodLabel, s.status, (s.total / 100).toFixed(2)])];
    const url = URL.createObjectURL(new Blob([exportCsv(rows)], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url; a.download = `ventas-${ctx.companyId}-${ctx.branchKey}-${day}.csv`; a.click();
    URL.revokeObjectURL(url);
    show('Reporte exportado a CSV.');
  };

  const loadConsolidated = async () => {
    const groups = new Map<string, { rfc: string; name: string; total: number; tickets: number }>();
    for (const c of await repos.company.list()) {
      const all = await repos.sale.list(c.id);
      const s = summarize(all.filter((x) => dayKey(x.createdAt) === day));
      const g = groups.get(c.rfc) ?? { rfc: c.rfc, name: c.short, total: 0, tickets: 0 };
      g.total += s.total; g.tickets += s.tickets;
      groups.set(c.rfc, g);
    }
    const ops = (await repos.intercompany.list()).filter((o) => dayKey(o.createdAt) === day);
    setConsolidated({ groups: [...groups.values()], intercompany: eliminationFor(ops) });
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h2 className="display-md">Reportes</h2>
          <p className="lede">Operación de {ctx.company?.short}, {ctx.branch?.name}. Zona horaria America/Mexico_City.</p>
        </div>
        <div className="page-actions">
          <button className="btn btn-outline"><Icon name="i-calendar" />Últimos 14 días</button>
          <button className="btn btn-primary" id="exportReportBtn" onClick={exportReport}><Icon name="i-download" />Exportar CSV</button>
        </div>
      </div>

      <div className="stat-band">
        <div className="stat"><span className="stat-label">Venta del día</span><strong className="stat-value" id="reportDaySales">{formatMoney(sum.total)}</strong>
          <span className="stat-meta positive">{prevAvg ? `${sum.total >= prevAvg ? '+' : ''}${(((sum.total - prevAvg) / prevAvg) * 100).toFixed(1)}% contra el promedio` : 'Sin historial'}</span></div>
        <div className="stat"><span className="stat-label">Tickets</span><strong className="stat-value" id="reportTickets">{sum.tickets}</strong><span className="stat-meta">{sum.cancelled} cancelados no incluidos</span></div>
        <div className="stat"><span className="stat-label">Ticket promedio</span><strong className="stat-value">{formatMoney(sum.average)}</strong><span className="stat-meta">por venta cerrada</span></div>
        <div className="stat"><span className="stat-label">IVA trasladado</span><strong className="stat-value">{formatMoney(sum.iva)}</strong><span className="stat-meta">16% incluido en el precio</span></div>
      </div>

      <div className="report-grid">
        <section className="panel chart-panel">
          <div className="panel-head">
            <div><h3 className="panel-title">Ventas por día</h3><p className="panel-sub">14 días recientes, sucursal activa</p></div>
            <span className="chart-legend"><span className="legend-bar" />Hoy<br /><span className="legend-line" />Promedio {compact(Math.round(prevAvg))}</span>
          </div>
          <div className="chart-wrap"><Chart values={series} /></div>
        </section>

        <div className="report-side">
          <section className="panel">
            <div className="panel-head"><div><h3 className="panel-title">Formas de pago</h3><p className="panel-sub">Participación del día</p></div></div>
            <div className="panel-body">
              <div className="stacked-bar">
                {MIX.filter(([k]) => mix[k] > 0).map(([k, , color]) => <span key={k} style={{ width: (mixTotal ? (mix[k] / mixTotal) * 100 : 0) + '%', background: color }} />)}
              </div>
              <div className="mix-list" id="reportMixRows">
                {MIX.filter(([k]) => (k !== 'credit' && k !== 'voucher' && k !== 'caja') || mix[k] > 0).map(([k, label, color]) => (
                  <div key={k} className="mix-list-row"><span className="mix-swatch" style={{ background: color }} />{label} <strong>{mixTotal ? Math.round((mix[k] / mixTotal) * 100) : 0}%, {formatMoney(mix[k])}</strong></div>
                ))}
              </div>
            </div>
          </section>

          {canConsolidate ? (
            <section className="panel">
              <div className="panel-head"><div><h3 className="panel-title">Consolidado del grupo</h3><p className="panel-sub">Por RFC, sin operaciones entre empresas</p></div>
                <button className="btn btn-outline btn-sm" id="consolidatedBtn" onClick={loadConsolidated}>Ver consolidado</button></div>
              {consolidated && (
                <div className="panel-body" id="consolidatedRows">
                  {consolidated.groups.map((g) => <div key={g.rfc} className="mix-list-row">{g.name} <span className="mono">{g.rfc}</span> <strong>{g.tickets} tickets, {formatMoney(g.total)}</strong></div>)}
                  <div className="mix-list-row" id="icElimination">Operaciones intercompany del día (eliminadas, no entran a caja) <strong>{formatMoney(consolidated.intercompany)}</strong></div>
                  <div className="mix-list-row"><strong>Total grupo {formatMoney(consolidated.groups.reduce((s, g) => s + g.total, 0))}</strong></div>
                </div>
              )}
            </section>
          ) : (
            <div className="callout locked">
              <Icon name="i-lock" />
              <p>La vista consolidada del grupo requiere rol de administrador o auditor de grupo.</p>
              <button className="link-btn" onClick={() => show('Solicitud enviada al administrador del grupo.')}>Solicitar acceso</button>
            </div>
          )}
        </div>
      </div>

      <div className="report-lower">
        <section className="panel">
          <div className="panel-head"><div><h3 className="panel-title">Más vendidos</h3><p className="panel-sub">Por unidades y venta del día</p></div></div>
          <ol className="rank-list" id="topProducts">
            {top.map((t, i) => (
              <li key={t.name}><span className="rank-num">{String(i + 1).padStart(2, '0')}</span><span className="rank-name">{t.name}<span>{t.units} piezas</span></span><span className="rank-value">{formatMoney(t.revenue)}</span></li>
            ))}
            {top.length === 0 && <li><span className="rank-name">Aún no hay ventas hoy.</span></li>}
          </ol>
        </section>
        <section className="panel">
          <div className="panel-head"><div><h3 className="panel-title">Por resurtir</h3><p className="panel-sub">Productos en o bajo el mínimo</p></div><button className="link-btn" onClick={() => setView('inventario')}>Ver inventario</button></div>
          <ul className="alert-list">
            {low.map((p) => <li key={p.id}><span className="tag warn">Bajo mínimo</span><strong>{p.name}</strong><b>{p.stock[ctx.branchKey]} / {p.min}</b></li>)}
            {low.length === 0 && <li><span className="tag ok">Sin alertas</span><strong>Todo el stock está sobre el mínimo.</strong></li>}
          </ul>
        </section>
      </div>
    </>
  );
}
