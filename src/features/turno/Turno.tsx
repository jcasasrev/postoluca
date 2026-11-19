import { useCallback, useEffect, useState } from 'react';
import { countPending } from '../../data/pendingSales';
import { openShift, saveCounts } from '../../data/shiftService';
import { can } from '../../domain/permissions';
import { DENOMS, cashDifference, countTotal, expectedCash } from '../../domain/cash';
import { formatMoney, toCents } from '../../domain/money';
import { useShift } from '../../stores/shift';
import { useToast, useUi } from '../../stores/ui';
import { Icon } from '../../ui/Icon';
import { useSaleContext } from '../venta/useSaleContext';
import { CloseShiftModal } from './CloseShiftModal';
import { CorteXPanel } from './CorteXPanel';
import { MovementModal } from './MovementModal';

const timeFmt = new Intl.DateTimeFormat('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false });

export function Turno() {
  const ctx = useSaleContext();
  const show = useToast((s) => s.show);
  const setView = useUi((s) => s.setView);
  const shift = ctx.shift;
  const [managerView, setManagerView] = useState(false);
  const [modal, setModal] = useState<'x' | 'close' | 'movement' | null>(null);
  const [pending, setPending] = useState(0);
  const [fund, setFund] = useState('1500');

  const reload = useCallback(() => useShift.getState().load(ctx.companyId), [ctx.companyId]);
  useEffect(() => {
    void reload();
    void countPending(ctx.companyId, ctx.branchKey).then(setPending);
  }, [reload, ctx.companyId, ctx.branchKey]);

  if (!shift) return null;
  const canSeeExpected = can(ctx.user.role, 'view_expected_cash');
  const counted = countTotal(shift.counts);
  const expected = expectedCash(shift);
  const difference = cashDifference(counted, expected);
  const masked = !(managerView && canSeeExpected);
  const mixTotal = shift.cashSales + shift.cardSales + shift.transferSales + shift.creditSales + (shift.voucherSales ?? 0);
  const pct = (n: number) => (mixTotal ? (n / mixTotal) * 100 : 0) + '%';

  const setCount = async (index: number, value: string) => {
    const counts = shift.counts.slice();
    counts[index] = Math.max(0, Math.floor(Number(value) || 0));
    await saveCounts(ctx.companyId, ctx.branchKey, counts);
    await reload();
  };

  const open = async () => {
    const r = await openShift(ctx.companyId, ctx.branchKey, toCents(fund));
    if (r.ok) { show('Turno abierto. Ya puedes registrar ventas.'); await reload(); setView('venta'); }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h2 className="display-md">{shift.open ? `Turno ${shift.number}` : `Turno ${shift.number} cerrado`}</h2>
          <p className="lede">
            {shift.open
              ? `${ctx.branch?.name}, ${ctx.branch?.register}. Abierto hoy a las ${shift.openedAt}.`
              : 'Corte Z emitido. Abre un turno para volver a cobrar.'}
          </p>
        </div>
        <div className="page-actions">
          <button className="btn btn-outline" disabled={!shift.open} onClick={() => setModal('x')}><Icon name="i-receipt" />Corte X</button>
          {shift.open && <button className="btn btn-primary" id="closeShiftBtn" onClick={() => setModal('close')}>Cerrar turno</button>}
        </div>
      </div>

      {!shift.open && (
        <section className="panel" style={{ marginBottom: 16 }}>
          <div className="panel-head"><div><h3 className="panel-title">Abrir turno</h3><p className="panel-sub">Captura el fondo de caja inicial.</p></div></div>
          <div className="panel-body">
            <label className="field"><span>Fondo de caja</span>
              <span className="money-input"><span>$</span><input id="openFund" type="number" min="0" step="0.01" value={fund} onChange={(e) => setFund(e.target.value)} /></span>
            </label>
            <button className="btn btn-primary" id="openShiftBtn" onClick={open}>Abrir turno</button>
          </div>
        </section>
      )}

      <div className="status-strip">
        <span className={'tag ' + (shift.open ? 'ok' : 'muted')}><span className="mini-dot" />{shift.open ? 'Turno abierto' : 'Turno cerrado'}</span>
        <span>{pending} {pending === 1 ? 'ticket en borrador' : 'tickets en borrador'}</span>
        {pending > 0 && (
          <button className="btn btn-outline btn-sm pending-strip-btn" type="button" onClick={() => setView('venta')}>
            <Icon name="i-clock" /><span>Ventas pendientes</span><b className="pending-strip-count">{pending}</b>
          </button>
        )}
        <span className="strip-right"><Icon name="i-check-circle" /><span>Todo sincronizado</span></span>
      </div>

      <div className="stat-band">
        <div className="stat"><span className="stat-label">Ventas del turno</span><strong className="stat-value">{formatMoney(shift.salesTotal)}</strong><span className="stat-meta">{shift.tickets} tickets</span></div>
        <div className="stat"><span className="stat-label">Ticket promedio</span><strong className="stat-value">{formatMoney(shift.tickets ? Math.round(shift.salesTotal / shift.tickets) : 0)}</strong><span className="stat-meta">Contado y tarjeta</span></div>
        <div className="stat"><span className="stat-label">Cobrado en efectivo</span><strong className="stat-value">{formatMoney(shift.cashSales)}</strong><span className="stat-meta">Incluye fondo de caja</span></div>
        <div className="stat"><span className="stat-label">Otros cobros</span><strong className="stat-value">{formatMoney(shift.cardSales + shift.transferSales)}</strong><span className="stat-meta">Tarjeta y transferencia</span></div>
      </div>

      <div className="shift-grid">
        <section className="panel count-panel">
          <div className="panel-head">
            <div><h3 className="panel-title">Arqueo ciego</h3><p className="panel-sub">Captura las piezas contadas. El importe esperado permanece oculto.</p></div>
            {canSeeExpected && (
              <label className="switch-label">
                <span>Vista de gerente</span>
                <span className="switch">
                  <input type="checkbox" checked={managerView} onChange={(e) => setManagerView(e.target.checked)} aria-label="Vista de gerente" />
                  <span className="switch-track" aria-hidden="true" />
                </span>
              </label>
            )}
          </div>
          <div className="table-scroll">
            <table className="count-table">
              <thead><tr><th>Denominación</th><th className="num">Piezas</th><th className="num">Importe</th></tr></thead>
              <tbody>
                {DENOMS.map((d, i) => (
                  <tr key={d.value}>
                    <td className="denom">{d.label}</td>
                    <td className="num">
                      <input className="count-input" type="number" min="0" step="1" placeholder="0" aria-label={`Piezas de ${d.label}`}
                        disabled={!shift.open} value={shift.counts[i] || ''} onChange={(e) => void setCount(i, e.target.value)} />
                    </td>
                    <td className="num amount">{formatMoney(d.value * (shift.counts[i] || 0))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="count-foot">
            <div className="count-figure"><span>Contado</span><strong id="countedTotal">{formatMoney(counted)}</strong></div>
            <div className="count-figure"><span>Esperado</span><strong id="expectedTotal" className={masked ? 'masked' : ''}>{masked ? '•••••' : formatMoney(expected)}</strong></div>
            <div className="count-figure"><span>Diferencia</span><strong id="differenceTotal" className={masked ? 'masked' : difference !== 0 ? 'is-diff' : 'is-ok'}>{masked ? '•••••' : formatMoney(difference)}</strong></div>
            <button className="link-btn" disabled={!shift.open} onClick={async () => { await saveCounts(ctx.companyId, ctx.branchKey, DENOMS.map(() => 0)); await reload(); }}>Borrar conteo</button>
          </div>
        </section>

        <div className="shift-side">
          <section className="panel">
            <div className="panel-head"><div><h3 className="panel-title">Cobros del turno</h3><p className="panel-sub">Formas de pago registradas</p></div><strong className="panel-total">{formatMoney(mixTotal)}</strong></div>
            <div className="panel-body">
              <div className="mix-row"><span className="mix-label">Efectivo</span><div className="mix-track"><span style={{ width: pct(shift.cashSales) }} /></div><strong>{formatMoney(shift.cashSales)}</strong></div>
              <div className="mix-row"><span className="mix-label">Tarjeta</span><div className="mix-track"><span className="alt" style={{ width: pct(shift.cardSales) }} /></div><strong>{formatMoney(shift.cardSales)}</strong></div>
              <div className="mix-row"><span className="mix-label">Transferencia</span><div className="mix-track"><span className="quiet" style={{ width: pct(shift.transferSales) }} /></div><strong>{formatMoney(shift.transferSales)}</strong></div>
              {(shift.voucherSales ?? 0) > 0 && <div className="mix-row"><span className="mix-label">Saldo a favor</span><div className="mix-track"><span className="quiet" style={{ width: pct(shift.voucherSales ?? 0) }} /></div><strong>{formatMoney(shift.voucherSales ?? 0)}</strong></div>}
              {shift.creditSales > 0 && <div className="mix-row"><span className="mix-label">Crédito</span><div className="mix-track"><span className="credit" style={{ width: pct(shift.creditSales) }} /></div><strong>{formatMoney(shift.creditSales)}</strong></div>}
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <div><h3 className="panel-title">Movimientos de caja</h3><p className="panel-sub">Autorizados durante el turno</p></div>
              {shift.open && <button className="btn btn-outline btn-sm" id="newMovementBtn" onClick={() => setModal('movement')}><Icon name="i-plus" />Movimiento</button>}
            </div>
            <ul className="movement-list">
              <li><span className="movement-icon in"><Icon name="i-plus" /></span><div><strong>Fondo de caja</strong><span>{shift.openedAt}, {ctx.user.name}</span></div><b>+{formatMoney(shift.opening)}</b></li>
              {(shift.movements ?? []).map((m) => (
                <li key={m.id}>
                  <span className={'movement-icon ' + m.kind}><Icon name={m.kind === 'in' ? 'i-plus' : 'i-minus'} /></span>
                  <div><strong>{m.reason}</strong><span>{timeFmt.format(new Date(m.at))}, autorizó {m.authorizedBy}</span></div>
                  <b>{m.kind === 'in' ? '+' : '−'}{formatMoney(m.amount)}</b>
                </li>
              ))}
              {!(shift.movements ?? []).length && shift.withdrawals > 0 && (
                <li><span className="movement-icon out"><Icon name="i-minus" /></span><div><strong>Retiro a bóveda</strong><span>11:12, autorizó G. Salas</span></div><b>−{formatMoney(shift.withdrawals)}</b></li>
              )}
              <li><span className="movement-icon in"><Icon name="i-cash" /></span><div><strong>Cobros en efectivo</strong><span>{shift.tickets} ventas del turno</span></div><b>+{formatMoney(shift.cashSales)}</b></li>
              {shift.cashRefunds > 0 && (
                <li><span className="movement-icon out"><Icon name="i-refresh" /></span><div><strong>Devoluciones en efectivo</strong><span>Reembolsos autorizados en efectivo</span></div><b>−{formatMoney(shift.cashRefunds)}</b></li>
              )}
            </ul>
          </section>

          <div className="callout"><Icon name="i-info" /><p>El corte X es informativo y no cierra el turno. El cierre Z bloquea la caja hasta abrir un turno nuevo.</p></div>
        </div>
      </div>

      <CorteXPanel open={modal === 'x'} onClose={() => setModal(null)} />
      <CloseShiftModal open={modal === 'close'} onClose={() => setModal(null)} onClosed={reload} />
      <MovementModal open={modal === 'movement'} onClose={() => setModal(null)} onSaved={reload} />
    </>
  );
}
