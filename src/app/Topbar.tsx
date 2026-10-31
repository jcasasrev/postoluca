import { useEffect, useState } from 'react';
import { drain } from '../data/outbox';
import { useCompany } from '../stores/company';
import { useConnection } from '../stores/connection';
import { useSession } from '../stores/session';
import { useToast, useUi, VIEW_TITLES } from '../stores/ui';
import { Icon } from '../ui/Icon';

const clock = new Intl.DateTimeFormat('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false });
const dateFmt = new Intl.DateTimeFormat('es-MX', { weekday: 'short', day: 'numeric', month: 'short' });

export function Topbar({ onSession }: { onSession(): void }) {
  const view = useUi((s) => s.view);
  const user = useSession((s) => s.user)!;
  const { companyId, companies } = useCompany();
  const { online, pending, setOnline } = useConnection();
  const show = useToast((s) => s.show);
  const [now, setNow] = useState(new Date());
  const [pop, setPop] = useState<'conn' | 'printer' | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 10000);
    return () => clearInterval(t);
  }, []);

  const company = companies.find((c) => c.id === companyId);

  const syncNow = async () => {
    const r = await drain();
    show(online ? `Sincronizadas ${r.ok.length}, rechazadas ${r.rejected.length}.` : 'Sin conexión: la cola se envía al reconectar.', r.rejected.length ? 'warn' : undefined);
  };

  return (
    <header className="topbar">
      <div className="mobile-brand"><Icon name="i-chainring" /></div>
      <div className="topbar-title">
        <p className="topbar-kicker"><span>Grupo Rodada</span><span className="sep" /><span>{company?.short}</span></p>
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
                <span>{pending} en cola</span>
                <button className="btn btn-outline btn-sm" onClick={syncNow}>Sincronizar ahora</button>
              </div>
            </div>
          )}
        </div>
        <div className="status-wrap">
          <button className="status-pill" aria-expanded={pop === 'printer'} onClick={() => setPop(pop === 'printer' ? null : 'printer')}>
            <span className="status-dot status-dot-ink" /><span>POS80</span>
          </button>
          {pop === 'printer' && (
            <div className="popover status-popover popover-right">
              <p className="popover-title">Impresora POS80</p>
              <p className="popover-text">Lista, 0 trabajos en cola. Papel 80 mm, 48 columnas. El cajón se abre con la venta en efectivo.</p>
              <div className="popover-foot"><span className="ok-text"><span className="mini-dot" /> Sin errores</span></div>
            </div>
          )}
        </div>
        <button className="topbar-user" type="button" aria-label="Opciones de sesión" onClick={onSession}><span>{user.initials}</span></button>
      </div>
    </header>
  );
}
