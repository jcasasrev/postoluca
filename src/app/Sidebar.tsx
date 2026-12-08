import { useEffect } from 'react';
import { branchOf } from '../features/venta/useSaleContext';
import { activeBranchKey, useCompany } from '../stores/company';
import { useConnection } from '../stores/connection';
import { useSession } from '../stores/session';
import { usePrinter, PRINTER_LABEL } from '../stores/printerStatus';
import { useShift } from '../stores/shift';
import { useUi, type ViewKey } from '../stores/ui';
import { Icon } from '../ui/Icon';

const NAV: Array<{ label?: string; items: Array<{ view: ViewKey; icon: string; text: string; kbd?: string }> }> = [
  {
    label: 'Operación',
    items: [
      { view: 'venta', icon: 'i-receipt', text: 'Venta', kbd: 'F1' },
      { view: 'turno', icon: 'i-cash', text: 'Turno y caja' },
      { view: 'inventario', icon: 'i-box', text: 'Inventario' },
      { view: 'devoluciones', icon: 'i-refresh', text: 'Devoluciones' },
      { view: 'pagos', icon: 'i-cash', text: 'Pagos y cobranza' }
    ]
  },
  {
    label: 'Control',
    items: [
      { view: 'reportes', icon: 'i-chart', text: 'Reportes' },
      { view: 'facturacion', icon: 'i-invoice', text: 'Facturación' },
      { view: 'intercompany', icon: 'i-swap', text: 'Intercompany' }
    ]
  }
];

export function Sidebar({ onCompany, onSession }: { onCompany(): void; onSession(): void }) {
  const { view, setView } = useUi();
  const { companyId, companies } = useCompany();
  const user = useSession((s) => s.user)!;
  const prn = usePrinter();
  const shift = useShift((s) => s.shift);
  const { online, pending } = useConnection();
  const setOutboxOpen = useUi((s) => s.setOutboxOpen);

  useEffect(() => {
    void useShift.getState().load(companyId);
  }, [companyId]);

  const company = companies.find((c) => c.id === companyId);
  const branch = branchOf(company?.branches.find((b) => b.key === activeBranchKey()), user);

  return (
    <aside className="sidebar">
      <div className="brand">
        <Icon name="i-nahel" className="brand-mark" />
        <div><span className="brand-word">GRUPO NAHEL</span><span className="brand-sub">punto de venta</span></div>
      </div>

      <button className="company-switch" onClick={onCompany} aria-haspopup="dialog">
        <span className="company-icon"><Icon name="i-building" /></span>
        <span className="company-switch-text">
          <span className="company-caption">Empresa activa</span>
          <span className="company-name">{company?.short}</span>
          <span className="company-rfc">{company?.rfc}</span>
        </span>
        <Icon name="i-chevron-down" className="chev" />
      </button>

      <div className="context-row">
        <Icon name="i-store" />
        <div><span>{branch?.name}</span><span>{branch?.register}, {user.turno ? user.turno.name.toLowerCase() : `turno ${shift?.number ?? '—'}`}</span></div>
      </div>

      <nav className="nav" aria-label="Secciones del punto de venta">
        {NAV.map((group) => (
          <div key={group.label} style={{ display: 'contents' }}>
            <span className="nav-label">{group.label}</span>
            {group.items.map((item) => (
              <button
                key={item.view} className={'nav-item' + (view === item.view ? ' is-active' : '')}
                data-view={item.view} onClick={() => setView(item.view)}
              >
                <Icon name={item.icon} /><span>{item.text}</span>
                {item.kbd && <span className="nav-kbd">{item.kbd}</span>}
              </button>
            ))}
          </div>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <div className="sync-card">
          <div className="sync-line">
            <span className={'live-dot' + (online ? '' : ' is-off')} />
            <span>{online ? (pending ? 'Pendientes' : 'En línea') : 'Sin conexión'}</span>
            <button className="link-btn" id="syncDetailsBtn" onClick={() => setOutboxOpen(true)}>Detalle</button>
          </div>
          <p id="sideSyncMeta">{pending ? `${pending} ${pending === 1 ? 'operación en cola' : 'operaciones en cola'}` : 'Todo sincronizado'}</p>
        </div>
        <div className="printer-line"><Icon name="i-printer" /><span>{prn.printer?.split(' ')[0] ?? 'POS80'} {PRINTER_LABEL[prn.state]}</span><span className="mini-dot" style={prn.state === 'ready' ? undefined : { background: 'var(--amber)' }} /></div>
        <div className="user-card">
          <button className="avatar" type="button" aria-label="Abrir opciones de sesión" onClick={onSession}>{user.initials}</button>
          <div className="user-card-text">
            <p className="user-name">{user.name}</p>
            <p className="user-role" id="sessionTurno">{user.roleLabel}, {user.turno ? user.turno.name.toLowerCase() : `turno ${shift?.number ?? '—'}`}</p>
          </div>
          <button className="icon-btn icon-btn-dark" aria-label="Opciones de usuario" onClick={onSession}><Icon name="i-more" /></button>
        </div>
      </div>
    </aside>
  );
}
