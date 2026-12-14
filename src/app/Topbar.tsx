import { useEffect, useState } from 'react';
import { getDevice } from '../data/device';
import { printer } from '../data/printer';
import { DeviceModal } from './DeviceModal';
import { usePrinter, PRINTER_LABEL } from '../stores/printerStatus';
import { useCompany } from '../stores/company';
import { useConnection } from '../stores/connection';
import { useSession } from '../stores/session';
import { useToast, useUi, VIEW_TITLES } from '../stores/ui';
import { syncNow } from './sync';
import { Icon } from '../ui/Icon';

const clock = new Intl.DateTimeFormat('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false });
const dateFmt = new Intl.DateTimeFormat('es-MX', { weekday: 'short', day: 'numeric', month: 'short' });

export function Topbar({ onSession }: { onSession(): void }) {
  const view = useUi((s) => s.view);
  const setOutboxOpen = useUi((s) => s.setOutboxOpen);
  const user = useSession((s) => s.user)!;
  const { companyId, companies } = useCompany();
  const { online, pending, setOnline } = useConnection();
  const [now, setNow] = useState(new Date());
  const [pop, setPop] = useState<'conn' | 'printer' | null>(null);
  const [deviceOpen, setDeviceOpen] = useState(false);
  const device = getDevice();
  const prn = { ...usePrinter(), mode: printer.mode };
  const show = useToast((st) => st.show);

  useEffect(() => {
    void prn.refresh();
    const t = setInterval(() => void prn.refresh(), 15000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 10000);
    return () => clearInterval(t);
  }, []);

  const company = companies.find((c) => c.id === companyId);

  return (
    <header className="topbar">
      <div className="mobile-brand"><Icon name="i-nahel" /></div>
      <div className="topbar-title">
        <p className="topbar-kicker"><span>GRUPO NAHEL</span><span className="sep" /><span>{company?.short}</span></p>
        <h1>{VIEW_TITLES[view]}</h1>
      </div>
      <div className="topbar-side">
        <div className="topbar-time"><span className="clock">{clock.format(now)}</span><span className="date">{dateFmt.format(now)}</span></div>
        <div className="status-wrap">
          <button className={'status-pill' + (online ? '' : ' is-offline')} aria-expanded={pop === 'conn'} onClick={() => setPop(pop === 'conn' ? null : 'conn')}>
            <span className="status-dot" /><span>{online ? 'En línea' : 'Sin conexión'}</span>
          </button>
          {pop === 'conn' && (
            <div className="popover status-popover">
              <p className="popover-title">Conexión del dispositivo</p>
              <p className="popover-text">
                {online ? 'Sincronizado. Puedes operar sin conexión y las ventas se envían al reconectar.' : 'Sin conexión. Las ventas se guardan en la cola y se envían al reconectar.'}
              </p>
              <div className="switch-row">
                <span>Simular sin conexión</span>
                <label className="switch">
                  <input type="checkbox" checked={!online} onChange={(e) => setOnline(!e.target.checked)} aria-label="Simular sin conexión" />
                  <span className="switch-track" aria-hidden="true" />
                </label>
              </div>
              <div className="popover-foot">
                <button className="link-btn" id="outboxDetailsBtn" onClick={() => { setPop(null); setOutboxOpen(true); }}>{pending} en cola · Ver detalle</button>
                <button className="btn btn-outline btn-sm" id="syncNowBtn" onClick={() => void syncNow()}>Sincronizar ahora</button>
              </div>
            </div>
          )}
        </div>
        <div className="status-wrap">
          <button className="status-pill" aria-expanded={pop === 'printer'} onClick={() => setPop(pop === 'printer' ? null : 'printer')}>
            <span className={'status-dot' + (prn.state === 'ready' ? '' : ' status-dot-warn')} /><span>{prn.printer?.split(' ')[0] ?? 'POS80'}</span>
          </button>
          {pop === 'printer' && (
            <div className="popover status-popover popover-right">
              <p className="popover-title">Impresora {prn.printer ?? 'POS80'}</p>
              <p className="popover-text">
                {PRINTER_LABEL[prn.state][0].toUpperCase() + PRINTER_LABEL[prn.state].slice(1)}, {prn.queued} {prn.queued === 1 ? 'trabajo' : 'trabajos'} en cola.
                {prn.detail ? ` ${prn.detail}` : ''} Papel 75 mm (área imprimible 60 mm), 40 columnas. {device.role === 'caja' ? 'El cajón se abre con la venta en efectivo.' : 'Este equipo no abre el cajón.'}
              </p>
              <div className="switch-row" id="deviceInfo">
                <span>Este equipo: <strong>{device.name}</strong> · {device.role === 'caja' ? 'Caja' : 'Terminal'}{printer.route() ? ` · Impresora ${printer.route()}${device.printer ? ' (fija)' : ''}` : ''}</span>
                <button className="link-btn" id="deviceEdit" onClick={() => { setPop(null); setDeviceOpen(true); }}>Cambiar</button>
              </div>
              <div className="popover-foot">
                {prn.state === 'ready'
                  ? <span className="ok-text"><span className="mini-dot" /> Sin errores</span>
                  : <span className="warn-text">Revisa la impresora o el servicio local</span>}
                <button className="btn btn-outline btn-sm" onClick={() => void prn.retry().then((n) => show(n ? `${n} trabajo(s) impreso(s).` : 'Sin trabajos pendientes o impresora no disponible.', n ? undefined : 'warn'))}>Reintentar</button>
                {prn.mode === 'service' && prn.state === 'ready' && <button className="btn btn-outline btn-sm" onClick={() => void printer.testPage().then((r) => show(r.ok ? 'Página de prueba enviada.' : `No se pudo imprimir: ${r.error ?? 'error'}`, r.ok ? undefined : 'warn'))}>Página de prueba</button>}
              </div>
            </div>
          )}
        </div>
        <DeviceModal open={deviceOpen} onClose={() => setDeviceOpen(false)} />
        <button className="topbar-user" type="button" aria-label="Opciones de sesión" onClick={onSession}><span>{user.initials}</span></button>
      </div>
    </header>
  );
}
