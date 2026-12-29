import { useCallback, useEffect, useState } from 'react';
import { repos } from '../../data/repositories';
import { norm } from '../../data/seed/helpers';
import { registerReturn, UNPAID_RETURN } from '../../data/returnService';
import { printer } from '../../data/printer';
import { returnTickets } from './returnTickets';
import { findRecentSale, listRecentSales, saleForReturn, type RecentSale } from '../../data/recentSales';
import type { PayMethod, ProductRecord, Sale } from '../../data/types';
import { formatMoney } from '../../domain/money';
import { returnTotal, settleExchange } from '../../domain/returns';
import { useSession } from '../../stores/session';
import { useShift } from '../../stores/shift';
import { useToast } from '../../stores/ui';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { useGuard } from '../../ui/useGuard';
import { useSaleContext } from '../venta/useSaleContext';

const dateTimeFmt = new Intl.DateTimeFormat('es-MX', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
const REASONS = [
  ['defectuoso', 'Producto defectuoso'], ['incorrecto', 'Talla o modelo incorrecto'], ['cambio', 'Cliente cambió de opinión'],
  ['incompleto', 'Pedido incompleto'], ['otro', 'Otro motivo']
] as const;

export function Devoluciones() {
  const ctx = useSaleContext();
  const authorize = useSession((s) => s.authorize);
  const show = useToast((s) => s.show);
  const [recent, setRecent] = useState<RecentSale[]>([]);
  const [recentOffline, setRecentOffline] = useState(false);
  const [loadingRecent, setLoadingRecent] = useState(true);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  /** Venta abierta para devolver; `catalogPrice` = venta del servidor con precios del catálogo (la lista no trae precios). */
  const [opened, setOpened] = useState<{ key: string; sale: Sale; catalogPrice: boolean; missing: number } | null>(null);
  const [query, setQuery] = useState('');
  const [notFound, setNotFound] = useState(false);
  const [qty, setQty] = useState<number[]>([]);
  const [reason, setReason] = useState('defectuoso');
  const [resolution, setResolution] = useState<'refund' | 'exchange' | 'credit'>('refund');
  const [refund, setRefund] = useState<PayMethod>('cash');
  const [restock, setRestock] = useState(true);
  const [exchange, setExchange] = useState<Record<string, number>>({});
  const [exchangeQuery, setExchangeQuery] = useState('');
  const [authOpen, setAuthOpen] = useState(false);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [success, setSuccess] = useState<{ title: string; text: string; tickets?: { ret: string[]; sale?: string[] }; printed?: string } | null>(null);

  const load = useCallback(async () => {
    setLoadingRecent(true);
    try {
      const r = await listRecentSales(ctx.companyId, ctx.branchKey);
      setRecent(r.items); setRecentOffline(r.offline);
    } finally { setLoadingRecent(false); }
    setProducts(await repos.product.list(ctx.companyId));
  }, [ctx.companyId, ctx.branchKey]);
  useEffect(() => { void load(); }, [load]);

  const sale = opened?.sale ?? null;

  const openSale = async (item: RecentSale) => {
    const r = await saleForReturn(ctx.companyId, ctx.branchKey, item);
    const s = r.sale;
    setOpened({ key: item.key, ...r }); setQty(s.lines.map(() => 0)); setReason('defectuoso'); setResolution('refund');
    setRefund(['cash', 'card', 'transfer'].includes(s.method) ? s.method : 'cash'); setRestock(true);
    setExchange({}); setExchangeQuery(''); setNotFound(false); setSuccess(null);
  };

  const search = async () => {
    if (!query.trim()) { show('Escribe el folio del ticket que quieres devolver.', 'warn'); return; }
    const found = await findRecentSale(ctx.companyId, recent, query);
    if (!found) { setOpened(null); setNotFound(true); return; }
    await openSale(found);
  };

  const requested = sale ? sale.lines.map((l, i) => ({ productId: l.productId, qty: qty[i] ?? 0 })).filter((r) => r.qty > 0) : [];
  const pieces = requested.reduce((s, r) => s + r.qty, 0);
  const returned = sale ? returnTotal(sale, requested) : 0;
  const exchangeLines = Object.entries(exchange).filter(([, q]) => q > 0).map(([id, q]) => ({ product: products.find((p) => p.id === id)!, qty: q }));
  const exchangeValue = exchangeLines.reduce((s, e) => s + e.product.price * e.qty, 0);
  const exchangePieces = exchangeLines.reduce((s, e) => s + e.qty, 0);
  const settlement = resolution === 'exchange' ? settleExchange(returned, exchangeValue) : resolution === 'credit' ? { kind: 'even' as const, amount: 0 } : { kind: 'refund' as const, amount: returned };
  const isPublic = !sale || sale.customerId === 'public';
  const unpaid = sale?.method === 'caja';
  const canSubmit = !unpaid && pieces > 0 && (resolution === 'refund' || (resolution === 'credit' && !isPublic) || (resolution === 'exchange' && exchangePieces > 0));

  const stepQty = (i: number, delta: number) => {
    if (!sale) return;
    const max = sale.lines[i].qty - sale.lines[i].returned;
    setQty(qty.map((q, idx) => (idx === i ? Math.min(max, Math.max(0, q + delta)) : q)));
    setSuccess(null);
  };

  const stepExchange = (p: ProductRecord, delta: number) => {
    const next = Math.min(p.stock[ctx.branchKey], Math.max(0, (exchange[p.id] ?? 0) + delta));
    if (delta > 0 && next === (exchange[p.id] ?? 0)) { show(`Sin stock disponible de ${p.name} para el cambio.`, 'warn'); return; }
    setExchange({ ...exchange, [p.id]: next });
    setSuccess(null);
  };

  const [confirm, confirming] = useGuard(async () => {
    if (!sale) return;
    if (!authorize(pin)) { setPinError('PIN de gerente incorrecto.'); return; }
    const r = await registerReturn({
      companyId: ctx.companyId, branch: ctx.branchKey, saleId: sale.id, ...(opened?.catalogPrice ? { sale } : {}), requested, reason, resolution,
      refundMethod: refund, restock, authorizedBy: 'Gerente', cashier: ctx.user.name, cashierCode: ctx.user.username, exchange: exchangeLines.map((e) => ({ productId: e.product.id, qty: e.qty }))
    });
    if (!r.ok) {
      setPinError(r.reason === 'invalid' ? r.error : r.reason === 'shift_closed' ? 'Abre un turno para devolver en efectivo.' : r.reason === 'stock' ? 'Sin existencia para el cambio.' : 'No se pudo registrar.');
      return;
    }
    setAuthOpen(false); setPin(''); setPinError('');
    // Se imprime la nota de crédito y, en un cambio, la venta del artículo nuevo; la cola de impresión no pierde ningún trabajo.
    const tickets = returnTickets(ctx, r.doc, r.exchangeSale);
    const drawer = r.settlement.kind !== 'even' && refund === 'cash' && !r.doc.credit;
    const p1 = await printer.print(tickets.ret, { openDrawer: drawer });
    const p2 = tickets.sale ? await printer.print(tickets.sale) : undefined;
    const bad = [p1, p2].filter((p) => p && !p.ok);
    const printed = bad.length ? (bad.some((p) => p?.queued) ? 'Impresora no disponible: el ticket quedó en cola.' : 'No se pudo imprimir; reimprime el ticket.') : 'Ticket impreso.';
    setSuccess({
      tickets, printed,
      title: `Devolución ${r.doc.id} registrada${r.exchangeSale ? ` · venta ${r.exchangeSale.id}` : ''}`,
      text: (r.doc.creditNoteRequired ? 'Se generará nota de crédito. ' : '') + (r.doc.credit ? `Saldo a favor ${formatMoney(r.doc.credit.remaining)} para ${r.doc.customer?.name ?? 'el cliente'}, vence ${r.doc.credit.expiresAt}. ` : '') + (r.exchangeSale ? `Cambio: se generó la venta ${r.exchangeSale.id} pagada con esta nota de crédito. ` : '') + 'Queda en cola de sincronización.'
    });
    setOpened(null);
    await load();
    await useShift.getState().load(ctx.companyId);
  });

  const exchangeMatches = products.filter((p) => !p.service && (!exchangeQuery || norm(`${p.name} ${p.sku}`).includes(norm(exchangeQuery))));
  const label = resolution === 'exchange'
    ? (exchangePieces === 0 ? 'Sin mercancía de cambio' : settlement.kind === 'collect' ? 'Diferencia a cobrar' : settlement.kind === 'refund' ? 'Diferencia a devolver' : 'Cambio equivalente')
    : resolution === 'credit' ? 'Saldo a favor del cliente' : 'Total a reembolsar';

  return (
    <>
      <div className="page-head">
        <div>
          <h2 className="display-md">Devoluciones</h2>
          <p className="lede">Busca el ticket de {ctx.company?.short}, elige las piezas y autoriza el reembolso.</p>
        </div>
        <div className="page-actions"><span className="tag warn"><Icon name="i-lock" />Requiere autorización de gerente</span></div>
      </div>

      <div className="return-layout">
        <section className="panel return-panel">
          <div className="panel-head">
            <div><h3 className="panel-title">Ticket original</h3><p className="panel-sub">Búsqueda por folio de esta empresa y sucursal</p></div>
            <span className="tag">{recent.length} {recent.length === 1 ? 'venta reciente' : 'ventas recientes'}</span>
          </div>
          <div className="panel-body">
            <div className="return-search-row">
              <label className="search-field">
                <Icon name="i-search" />
                <input id="returnSearch" type="search" placeholder="Folio del ticket, ej. T-001283" autoComplete="off" aria-label="Buscar ticket para devolución"
                  value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void search(); }} />
              </label>
              <button className="btn btn-primary" id="returnSearchBtn" onClick={() => void search()}>Buscar ticket</button>
            </div>
            {notFound && <div className="return-not-found"><Icon name="i-alert" /><p>No se encontró un ticket con ese folio en la sucursal activa.</p></div>}

            {sale && (
              <div className="return-sale">
                <div className="return-sale-head">
                  <div className="return-sale-id"><strong>{sale.nudo ?? sale.id}</strong><span>{sale.createdAt ? dateTimeFmt.format(new Date(sale.createdAt)) : ''}{opened?.catalogPrice ? '' : `, ${sale.methodLabel}`}</span></div>
                  <div className="return-sale-client"><strong>{sale.customerName}</strong><span>{sale.rfc || 'Sin RFC'}</span></div>
                  <div className="return-sale-tags">
                    <span className={'tag ' + (sale.status === 'Facturado' ? 'info' : 'muted')}>{sale.status === 'Facturado' ? 'CFDI emitido' : 'Ticket sin factura'}</span>
                    {!opened?.catalogPrice && <span className="tag">{formatMoney(sale.total)}</span>}
                  </div>
                </div>
                {opened?.catalogPrice && (
                  <p className="inline-note"><Icon name="i-info" />
                    Venta del servidor: la lista no trae precios, el reembolso se calcula con el precio de catálogo.
                    {opened.missing > 0 && ` ${opened.missing} ${opened.missing === 1 ? 'artículo no está' : 'artículos no están'} en el catálogo de este equipo y no se pueden devolver aquí.`}
                  </p>
                )}
                <div className="return-lines">
                  {sale.lines.map((l, i) => {
                    const available = l.qty - l.returned;
                    return (
                      <div key={i} className={'return-line' + (available === 0 ? ' is-full' : '')}>
                        <div className="return-line-main">
                          <strong>{l.name}</strong>
                          <span>{l.sku}, {formatMoney(l.price)}. {available === 0 ? 'Devuelto por completo' : `${available} de ${l.qty} disponibles`}</span>
                        </div>
                        <span className="return-qty">
                          <button aria-label="Quitar una pieza" disabled={(qty[i] ?? 0) <= 0} onClick={() => stepQty(i, -1)}><Icon name="i-minus" /></button>
                          <span>{qty[i] ?? 0}</span>
                          <button aria-label="Agregar una pieza" disabled={(qty[i] ?? 0) >= available} onClick={() => stepQty(i, 1)}><Icon name="i-plus" /></button>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="return-recent">
              <p className="return-section-label">Ventas recientes</p>
              <div className="return-recent-list">
                {recentOffline && <p className="empty-line">Sin conexión con el servidor: se muestran solo las ventas de este equipo.</p>}
                {recent.map((s) => (
                  <button key={s.key} className={'return-recent-item' + (s.key === opened?.key ? ' is-active' : '')} onClick={() => void openSale(s)}>
                    <span className="return-recent-id">{s.folio}</span>
                    <span className="return-recent-client">{s.customerName}{s.createdAt ? `, ${dateTimeFmt.format(new Date(s.createdAt))}` : ''}{s.seller ? `, ${s.seller}` : ''}</span>
                    {s.invoiced && <span className="tag info">Facturado</span>}
                    <strong>{s.total !== undefined ? formatMoney(s.total) : `${s.pieces} ${s.pieces === 1 ? 'pza' : 'pzas'}`}</strong>
                  </button>
                ))}
                {!loadingRecent && recent.length === 0 && <p className="empty-line">Sin ventas recientes en esta sucursal.</p>}
                {loadingRecent && recent.length === 0 && <p className="empty-line">Cargando ventas recientes…</p>}
              </div>
            </div>
          </div>
        </section>

        <aside className="return-side">
          <section className="panel">
            <div className="panel-head"><div><h3 className="panel-title">Datos de la devolución</h3><p className="panel-sub">Cantidades, motivo y resolución</p></div></div>
            <div className="panel-body">
              {!sale ? (
                <div className="return-empty"><Icon name="i-refresh" /><strong>Selecciona un ticket</strong><span>Elige una venta reciente o busca por folio para comenzar.</span></div>
              ) : (
                <div>
                  <div className="return-selection-row"><span>Piezas a devolver</span><strong id="returnPieces">{pieces}</strong></div>
                  <label className="field"><span>Motivo</span>
                    <select className="text-input" value={reason} onChange={(e) => setReason(e.target.value)}>
                      {REASONS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                    </select>
                  </label>
                  <div className="return-resolution-block">
                    <span className="return-section-label">Resolución</span>
                    <div className="return-resolution" role="group" aria-label="Tipo de resolución">
                      <button type="button" className={resolution === 'refund' ? 'is-active' : ''} onClick={() => setResolution('refund')}>Reembolso</button>
                      <button type="button" className={resolution === 'exchange' ? 'is-active' : ''} onClick={() => setResolution('exchange')}>Cambio de mercancía</button>
                      <button type="button" className={resolution === 'credit' ? 'is-active' : ''} disabled={isPublic} title={isPublic ? 'Solo clientes identificados' : undefined} onClick={() => setResolution('credit')}>Saldo a favor</button>
                    </div>
                  </div>

                  {resolution === 'exchange' && (
                    <div>
                      <div className="exchange-head"><span>Mercancía de cambio</span><span className="tag">{exchangePieces} {exchangePieces === 1 ? 'pieza' : 'piezas'}</span></div>
                      <label className="search-field exchange-search">
                        <Icon name="i-search" />
                        <input type="search" placeholder="Buscar producto para el cambio" autoComplete="off" aria-label="Buscar mercancía de cambio" value={exchangeQuery} onChange={(e) => setExchangeQuery(e.target.value)} />
                      </label>
                      <div className="exchange-products">
                        {exchangeMatches.map((p) => {
                          const selected = exchange[p.id] ?? 0;
                          const available = Math.max(0, p.stock[ctx.branchKey] - selected);
                          return (
                            <button key={p.id} type="button" className="exchange-product" disabled={available === 0} onClick={() => stepExchange(p, 1)}>
                              <span className="exchange-product-info"><strong>{p.name}</strong><span>{p.sku}, {p.stock[ctx.branchKey] === 0 ? 'Agotado' : `${available} disponibles`}</span></span>
                              <b className="exchange-product-price">{formatMoney(p.price)}</b>
                              <Icon name="i-plus" />
                            </button>
                          );
                        })}
                      </div>
                      <div className="exchange-lines">
                        {exchangeLines.map((e) => (
                          <div key={e.product.id} className="exchange-line">
                            <div className="exchange-line-info"><strong>{e.product.name}</strong><span>{e.qty} × {formatMoney(e.product.price)} = {formatMoney(e.product.price * e.qty)}</span></div>
                            <span className="return-qty">
                              <button type="button" aria-label="Quitar una pieza" onClick={() => stepExchange(e.product, -1)}><Icon name="i-minus" /></button>
                              <span>{e.qty}</span>
                              <button type="button" aria-label="Agregar una pieza" onClick={() => stepExchange(e.product, 1)}><Icon name="i-plus" /></button>
                            </span>
                          </div>
                        ))}
                        {!exchangeLines.length && <div className="exchange-empty">Busca y agrega la mercancía que se entregará al cliente.</div>}
                      </div>
                      <div className="exchange-totals">
                        <div><span>Valor devuelto</span><strong>{formatMoney(returned)}</strong></div>
                        <div><span>Valor del cambio</span><strong>{formatMoney(exchangeValue)}</strong></div>
                      </div>
                      <p className="exchange-note">La mercancía de cambio descuenta inventario. Si el cambio es más barato se devuelve la diferencia; si es más caro, el cliente la paga.</p>
                    </div>
                  )}

                  {resolution === 'credit' && <p className="exchange-note">No sale dinero de caja: el monto queda como saldo a favor del cliente (vigencia de 30 días) y se aplica como pago de una nueva venta del mismo cliente.</p>}
                  {(resolution === 'refund' || (resolution === 'exchange' && exchangePieces > 0 && settlement.amount > 0)) && (
                    <label className="field"><span>{resolution === 'refund' ? 'Forma de reembolso' : 'Forma de pago de la diferencia'}</span>
                      <select className="text-input" value={refund} onChange={(e) => setRefund(e.target.value as PayMethod)}>
                        <option value="cash">Efectivo</option><option value="card">Tarjeta</option><option value="transfer">Transferencia</option>
                      </select>
                    </label>
                  )}
                  <div className="return-toggle-row">
                    <label className="switch-label">
                      <span>Reintegrar pieza devuelta al inventario</span>
                      <span className="switch"><input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} aria-label="Reintegrar al inventario" /><span className="switch-track" aria-hidden="true" /></span>
                    </label>
                  </div>
                  {sale.status === 'Facturado' && (
                    <div className="return-invoice-note"><Icon name="i-invoice" /><span>Ticket facturado: se generará una nota de crédito por el importe devuelto.</span></div>
                  )}
                  {unpaid && (
                    <div className="return-invoice-note" id="returnUnpaidNote"><Icon name="i-info" /><span>{UNPAID_RETURN}</span></div>
                  )}
                  <div className="return-total-row"><span>{label}</span><strong id="returnTotal">{formatMoney(resolution === 'exchange' ? settlement.amount : returned)}</strong></div>
                  <button className="btn btn-primary btn-block" id="registerReturn" disabled={!canSubmit} onClick={() => { setPin(''); setPinError(''); setAuthOpen(true); }}>
                    {resolution === 'exchange' ? 'Registrar cambio' : 'Registrar devolución'}
                  </button>
                  <p className="inline-note"><Icon name="i-lock" /><span>La devolución queda en cola de sincronización y requiere el PIN de gerente.</span></p>
                </div>
              )}
            </div>
          </section>

          {success && (
            <div className="return-success" role="status">
              <span className="return-success-icon"><Icon name="i-check" /></span>
              <div><strong id="returnSuccessTitle">{success.title}</strong><span>{success.text}{success.printed}</span>
                {success.tickets && <span className="return-success-actions">
                  <button className="btn btn-outline" id="reprintReturn" onClick={() => void printer.print(success.tickets!.ret).then((p) => show(p.ok ? 'Devolución impresa.' : 'Impresora no disponible: quedó en cola.', p.ok ? undefined : 'warn'))}><Icon name="i-printer" />Reimprimir devolución</button>
                  {success.tickets.sale && <button className="btn btn-outline" id="reprintExchangeSale" onClick={() => void printer.print(success.tickets!.sale!).then((p) => show(p.ok ? 'Venta impresa.' : 'Impresora no disponible: quedó en cola.', p.ok ? undefined : 'warn'))}><Icon name="i-printer" />Reimprimir venta</button>}
                </span>}</div>
            </div>
          )}
          <div className="callout"><Icon name="i-info" /><p>Se permiten devoluciones parciales. Si el ticket está facturado, el CFDI se cancela o se sustituye con nota de crédito.</p></div>
        </aside>
      </div>

      <Modal
        open={authOpen} onClose={() => setAuthOpen(false)} title="Autorizar devolución" sub={`${sale?.id ?? ''}, ${formatMoney(returned)}`}
        footer={<>
          <button className="btn btn-outline" onClick={() => setAuthOpen(false)}>Cancelar</button>
          <button className="btn btn-primary" id="confirmReturnAuth" disabled={confirming} onClick={confirm}>Registrar devolución</button>
        </>}
      >
        <div className="return-auth-summary">
          <div><span>Devolución</span><strong>{formatMoney(returned)}</strong><small>{pieces} piezas</small></div>
          <div><span>Mercancía de cambio</span><strong>{formatMoney(exchangeValue)}</strong><small>{exchangePieces} piezas</small></div>
          <div><span>{settlement.kind === 'collect' ? 'Cobro' : 'Reembolso'}</span><strong>{formatMoney(settlement.amount)}</strong><small>{refund === 'cash' ? 'Efectivo' : refund === 'card' ? 'Tarjeta' : 'Transferencia'}</small></div>
        </div>
        <label className="field"><span>PIN de gerente</span>
          <input className="text-input pin-input" id="returnManagerPin" type="password" inputMode="numeric" maxLength={4} placeholder="••••" autoComplete="off" value={pin} onChange={(e) => { setPin(e.target.value); setPinError(''); }} />
        </label>
        {pinError && <p className="login-message" role="alert">{pinError}</p>}
        <p className="inline-note"><Icon name="i-lock" /><span>Demo: usa el PIN 1234 para autorizar la operación.</span></p>
      </Modal>
    </>
  );
}
