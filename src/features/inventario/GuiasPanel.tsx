import { useCallback, useEffect, useMemo, useState } from 'react';
import { formatFechaGuia, type GuiaLinea, type GuiaTraslado } from '../../api/guias';
import { enviosDe, recepcionesDe, reenviarRecepcion, registrarRecepcion, type EnvioRecepcion } from '../../data/guiaRecepcionService';
import type { BranchKey, GuiaRecepcion } from '../../data/types';
import { ESTADO_RECEPCION, evaluarRecepcion, lineKey } from '../../domain/guiaRecepcion';
import { useConnection } from '../../stores/connection';
import { useToast } from '../../stores/ui';
import { Icon } from '../../ui/Icon';
import { SidePanel } from '../../ui/SidePanel';
import { useSaleContext } from '../venta/useSaleContext';
import { useGuiaDetalle, useGuias } from './useGuias';

const stamp = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** Etiqueta del envío al servidor de una recepción ya registrada. */
function envioTag(r: GuiaRecepcion, e?: EnvioRecepcion) {
  if (r.sentAt || e?.status === 'done') return <span className="tag ok" title={r.serverFolio ? `Folio del servidor: ${r.serverFolio}` : undefined}>Enviada</span>;
  if (e?.status === 'rejected') return <span className="tag danger" title={e.message}>Rechazada</span>;
  return <span className="tag info">Pendiente de enviar</span>;
}
const TAG = { completa: 'ok', parcial: 'warn', sin_recibir: 'warn' } as const;

/** Guías de traslado hacia la sucursal del cajero: «Ver» abre el detalle donde se registra lo recibido por partida. */
export function GuiasPanel({ kosu }: { kosu: string | undefined }) {
  const ctx = useSaleContext();
  const show = useToast((s) => s.show);
  const { guias, loading, error, updatedAt, reload } = useGuias(kosu);
  const [sel, setSel] = useState<GuiaTraslado | null>(null);
  const detalle = useGuiaDetalle(sel?.idmaeedo ?? null);
  const totalPiezas = detalle.lineas.reduce((s, l) => s + l.cantidad, 0);

  const [recepciones, setRecepciones] = useState<Map<number, GuiaRecepcion>>(new Map());
  const [envios, setEnvios] = useState<Map<number, EnvioRecepcion>>(new Map());
  const pending = useConnection((c) => c.pending); // cambia al enviarse o rechazarse una operación
  const loadRecepciones = useCallback(async () => {
    const rows = await recepcionesDe(ctx.companyId);
    setRecepciones(new Map(rows.map((r) => [r.idmaeedo, r])));
    setEnvios(await enviosDe(ctx.companyId, rows.map((r) => r.idmaeedo)));
  }, [ctx.companyId]);
  useEffect(() => { void loadRecepciones(); }, [loadRecepciones, pending]);

  return (
    <>
      <section className="panel transfer-docs-panel" id="guiasTraslado">
        <div className="panel-head transfer-docs-head">
          <div>
            <h3 className="panel-title">Guías de traslado hacia tu sucursal</h3>
            <p className="panel-sub">{kosu ? `Sucursal ${kosu}` : 'Sin sucursal'}{updatedAt ? ` · consultado ${stamp.format(new Date(updatedAt))}` : ''}</p>
          </div>
          <div className="transfer-tools">
            <button className="btn btn-outline btn-sm" type="button" onClick={reload} disabled={loading}><Icon name="i-refresh" />{loading ? 'Consultando…' : 'Actualizar'}</button>
          </div>
        </div>
        {error && <div className="callout transfer-callout"><Icon name="i-info" /><p>{error}{guias.length ? ' Se muestran las últimas guías consultadas.' : ''}</p></div>}
        {guias.length > 0 ? (
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Guía</th><th>Fecha</th><th>Surtió</th><th>Elaboró</th><th className="num">Partidas</th><th className="num">Piezas</th><th>Estado</th><th /></tr></thead>
              <tbody>
                {guias.map((g) => {
                  const r = recepciones.get(g.idmaeedo);
                  return (
                    <tr key={g.idmaeedo} data-guia={g.folio}>
                      <td><strong className="mono">{g.folio}</strong></td>
                      <td>{formatFechaGuia(g.fecha)}</td>
                      <td>{g.sucursal ? `Sucursal ${g.sucursal}` : '—'}</td>
                      <td>{g.elaboro || '—'}</td>
                      <td className="num">{g.partidas}</td>
                      <td className="num">{g.piezas}</td>
                      <td>{r ? <><span className={'tag ' + TAG[r.estado]}>{ESTADO_RECEPCION[r.estado]}</span> {envioTag(r, envios.get(g.idmaeedo))}</> : <span className="tag info">Por recibir</span>}</td>
                      <td><button className="btn btn-outline btn-sm" type="button" aria-label={`Ver guía ${g.folio}`} onClick={() => setSel(g)}>{r ? 'Ver' : 'Recibir'}</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          !loading && !error && <div className="transfer-empty"><strong>Sin guías en camino</strong><span>No hay guías de traslado dirigidas a esta sucursal.</span></div>
        )}
      </section>

      <SidePanel
        size="xl" open={!!sel} onClose={() => setSel(null)} title={sel ? `Guía ${sel.folio}` : 'Guía'}
        sub={sel ? `${formatFechaGuia(sel.fecha)}${sel.sucursal ? ` · surtió sucursal ${sel.sucursal}` : ''}${sel.elaboro ? ` · elaboró ${sel.elaboro}` : ''} · ${plural(detalle.lineas.length || sel.partidas, 'partida', 'partidas')} · ${plural(detalle.lineas.length ? totalPiezas : sel.piezas, 'pieza', 'piezas')}` : undefined}
      >
        {detalle.error && (
          <div className="callout"><Icon name="i-info" /><p>{detalle.error} <button className="btn btn-outline btn-sm" type="button" onClick={detalle.reload}>Reintentar</button></p></div>
        )}
        {detalle.loading && !detalle.lineas.length && <p className="panel-sub">Consultando artículos…</p>}
        {sel && detalle.lineas.length > 0 && (
          <RecepcionForm
            key={sel.idmaeedo} guia={sel} lineas={detalle.lineas} recepcion={recepciones.get(sel.idmaeedo) ?? null}
            companyId={ctx.companyId} branch={ctx.branchKey} envio={envios.get(sel.idmaeedo)} userName={ctx.user.name} userCode={ctx.user.username}
            onSaved={async () => { await loadRecepciones(); show(`Recepción de la guía ${sel.folio} registrada; se enviará al servidor.`); }}
            onRetry={async () => { await reenviarRecepcion(ctx.companyId, sel.idmaeedo); await loadRecepciones(); }}
          />
        )}
        {!detalle.loading && !detalle.error && sel && detalle.lineas.length === 0 && <p className="panel-sub">La guía no trae partidas.</p>}
      </SidePanel>
    </>
  );
}

function RecepcionForm({ guia, lineas, recepcion, companyId, branch, envio, userName, userCode, onSaved, onRetry }: {
  guia: GuiaTraslado; lineas: GuiaLinea[]; recepcion: GuiaRecepcion | null; companyId: string; branch: BranchKey; envio?: EnvioRecepcion; userName: string; userCode?: string; onSaved(): Promise<void>; onRetry(): Promise<void>;
}) {
  const [capturado, setCapturado] = useState<Record<string, string>>({});
  const [nota, setNota] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const ev = useMemo(() => evaluarRecepcion(lineas, capturado), [lineas, capturado]);
  const set = (k: string, v: string) => { setCapturado((c) => ({ ...c, [k]: v })); setError(''); };
  const fill = (f: (l: GuiaLinea) => string) => { setCapturado(Object.fromEntries(lineas.map((l) => [lineKey(l), f(l)]))); setError(''); };

  if (recepcion) {
    const faltan = recepcion.lineas.reduce((s, l) => s + (l.esperada - l.recibida), 0);
    return (
      <>
        <div className="callout"><Icon name="i-info" /><p><span className={'tag ' + TAG[recepcion.estado]}>{ESTADO_RECEPCION[recepcion.estado]}</span> Registrada por {recepcion.receivedByCode ?? recepcion.receivedBy} el {stamp.format(new Date(recepcion.receivedAt))}.{recepcion.nota ? ` Motivo: ${recepcion.nota}` : ''} {envioTag(recepcion, envio)}</p></div>
        {!recepcion.sentAt && envio?.status === 'rejected' && (
          <div className="callout"><Icon name="i-info" /><p>El servidor rechazó la recepción: {envio.message} <button className="btn btn-outline btn-sm" type="button" onClick={() => void onRetry()}>Reintentar</button></p></div>
        )}
        {!recepcion.sentAt && !envio && <p className="panel-sub">Aún no se ha enviado al servidor. <button className="btn btn-outline btn-sm" type="button" onClick={() => void onRetry()}>Enviar ahora</button></p>}
        <div className="table-scroll">
          <table className="data-table doc-lines-table">
            <thead><tr><th>Código</th><th>Descripción</th><th className="num">Guía</th><th className="num">Recibida</th><th className="num">Diferencia</th><th>Unidad</th></tr></thead>
            <tbody>
              {recepcion.lineas.map((l) => (
                <tr key={l.idmaeddo || l.codigo}>
                  <td className="mono">{l.codigo}</td><td>{l.descripcion}</td><td className="num">{l.esperada}</td><td className="num">{l.recibida}</td>
                  <td className="num">{l.recibida < l.esperada ? <strong style={{ color: "#7A5410" }}>−{Math.round((l.esperada - l.recibida) * 1000) / 1000}</strong> : '—'}</td><td>{l.unidad}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {faltan > 0 && <p className="panel-sub">Faltaron {Math.round(faltan * 1000) / 1000} piezas respecto a la guía.</p>}
      </>
    );
  }

  const confirm = async () => {
    setSaving(true); setError('');
    try {
      const r = await registrarRecepcion({ companyId, branch, guia, lineas, capturado, nota, receivedBy: userName, receivedByCode: userCode });
      if (!r.ok) { setError(r.error); return; }
      await onSaved();
    } finally { setSaving(false); }
  };
  const canConfirm = ev.completo && (!ev.requiereMotivo || nota.trim().length > 0) && !saving;

  return (
    <>
      <div className="transfer-tools" style={{ marginBottom: 8 }}>
        <button className="btn btn-outline btn-sm" type="button" onClick={() => fill((l) => String(l.cantidad))}>Recibir todo</button>
        <button className="btn btn-outline btn-sm" type="button" onClick={() => fill(() => '0')}>Nada llegó (todas las partidas)</button>
      </div>
      <div className="table-scroll">
        <table className="data-table doc-lines-table">
          <thead><tr><th>Código</th><th>Descripción</th><th className="num">Guía</th><th className="num">Recibida</th><th className="num">Diferencia</th></tr></thead>
          <tbody>
            {lineas.map((l) => {
              const k = lineKey(l);
              const v = ev.recibidas[k];
              const err = ev.errores[k];
              return (
                <tr key={k}>
                  <td className="mono">{l.codigo}</td>
                  <td>{l.descripcion}<span className="cell-sub">{l.unidad}</span></td>
                  <td className="num">{l.cantidad}</td>
                  <td className="num">
                    <input
                      type="text" inputMode="decimal" className="text-input" aria-label={`Cantidad recibida de ${l.codigo}`}
                      aria-invalid={!!err} value={capturado[k] ?? ''} placeholder="0" onChange={(e) => set(k, e.target.value)}
                    />
                    <button className="btn btn-outline btn-sm" type="button" title="Recibió lo que dice la guía" aria-label={`Recibí todo de ${l.codigo}`} onClick={() => set(k, String(l.cantidad))}>Todo</button>
                    <button className="btn btn-outline btn-sm" type="button" title="La mercancía de esta partida no llegó" aria-label={`No llegó ${l.codigo}`} aria-pressed={capturado[k] === "0"} style={capturado[k] === "0" ? { borderColor: "var(--red)", color: "var(--red)" } : undefined} onClick={() => set(k, "0")}>No llegó</button>
                    {err && <span className="cell-sub" style={{ color: "var(--red)" }} role="alert">{err}</span>}
                  </td>
                  <td className="num">{v == null ? '—' : v < l.cantidad ? <strong style={{ color: "#7A5410" }}>−{Math.round((l.cantidad - v) * 1000) / 1000}</strong> : '0'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="panel-sub">Esperadas {ev.esperadas} · Recibidas {ev.recibidasTotal} · Faltantes {ev.completo ? ev.faltantes : '—'}</p>
      {ev.requiereMotivo && (
        <label className="field">
          <span>Motivo de la diferencia (obligatorio)</span>
          <textarea className="text-input" rows={2} value={nota} onChange={(e) => { setNota(e.target.value); setError(''); }} placeholder="Ej. caja dañada, mercancía no llegó…" />
        </label>
      )}
      {error && <p style={{ color: "var(--red)", fontSize: 11 }} role="alert">{error}</p>}
      <div style={{ marginTop: 12 }}>
        <button className="btn btn-primary" type="button" disabled={!canConfirm} onClick={confirm}>Confirmar recepción</button>
      </div>
    </>
  );
}
