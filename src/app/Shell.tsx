import { useState } from 'react';
import { branchOf } from '../features/venta/useSaleContext';
import { activeBranchKey, useCompany } from '../stores/company';
import { useSession } from '../stores/session';
import { useShift } from '../stores/shift';
import { useToast, useUi } from '../stores/ui';
import { Icon } from '../ui/Icon';
import { Modal } from '../ui/Modal';
import { OutboxPanel } from './OutboxPanel';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { useAutoSync } from './useAutoSync';
import { VIEWS } from './views';

function CompanyModal({ open, onClose }: { open: boolean; onClose(): void }) {
  const { companyId, companies, switchCompany } = useCompany();
  const show = useToast((s) => s.show);
  const [blocked, setBlocked] = useState(false);

  const choose = async (id: string) => {
    const r = await switchCompany(id);
    if (r.ok) {
      setBlocked(false);
      onClose();
      if (id !== companyId) show('Empresa cambiada. Catálogo, folios e inventario ahora son de la nueva empresa.');
    } else if (r.reason === 'shift_open') {
      setBlocked(true);
    }
  };

  return (
    <Modal open={open} onClose={() => { setBlocked(false); onClose(); }} title="Cambiar empresa" sub="La empresa activa define catálogo, folios, caja e inventario.">
      <div className="company-list">
        {companies.map((c) => (
          <button key={c.id} className={'company-option' + (c.id === companyId ? ' is-current' : '')} onClick={() => choose(c.id)}>
            <span className="company-icon"><Icon name="i-building" /></span>
            <div><strong>{c.short}</strong><span>{c.rfc}</span></div>
            {c.id === companyId && <span className="tag ok">Activa</span>}
          </button>
        ))}
      </div>
      {blocked && (
        <div className="callout" role="alert">
          <Icon name="i-alert" />
          <p>No se puede cambiar de empresa con el turno abierto. Genera el corte Z en Turno y caja, sincroniza la cola y vuelve a intentarlo.</p>
        </div>
      )}
    </Modal>
  );
}

function SessionModal({ open, onClose }: { open: boolean; onClose(): void }) {
  const user = useSession((s) => s.user);
  const logout = useSession((s) => s.logout);
  const { companyId, companies } = useCompany();
  const shift = useShift((s) => s.shift);
  if (!user) return null;
  const company = companies.find((c) => c.id === companyId);
  const branch = branchOf(company?.branches.find((b) => b.key === activeBranchKey()), user);
  return (
    <Modal
      open={open} onClose={onClose} title="Sesión activa" sub="Usuario y contexto de esta caja" className="session-modal"
      footer={<>
        <button className="btn btn-outline" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" onClick={() => { onClose(); logout(); }}><Icon name="i-lock" />Cerrar sesión</button>
      </>}
    >
      <div className="session-card">
        <span className="avatar session-avatar">{user.initials}</span>
        <div className="session-identity"><strong>{user.name}</strong><span>@{user.username} · {user.roleLabel}</span></div>
        <span className={'session-live' + (shift?.open ? '' : ' is-closed')}><span /><span>{shift?.open ? 'En caja' : 'Turno cerrado'}</span></span>
      </div>
      <div className="session-details">
        <div><span>Empresa</span><strong>{company?.short}</strong></div>
        <div><span>Sucursal</span><strong>{branch?.name}</strong></div>
        <div><span>Caja y turno</span><strong>{branch?.register} · Turno {shift?.number}</strong></div>
        <div><span>Acceso</span><strong>{user.access}</strong></div>
      </div>
      <p className="inline-note"><Icon name="i-lock" />Al cerrar sesión se descarta el ticket en curso. Las ventas pendientes y la caja permanecen en el equipo.</p>
    </Modal>
  );
}

export function Shell() {
  const view = useUi((s) => s.view);
  const [modal, setModal] = useState<'company' | 'session' | null>(null);
  useAutoSync();
  const Current = VIEWS[view];
  return (
    <div className="app" id="app">
      <Sidebar onCompany={() => setModal('company')} onSession={() => setModal('session')} />
      <div className="main">
        <Topbar onSession={() => setModal('session')} />
        <main className="views" id="views">
          <section className={`view view-${view} is-active`} id={`view-${view}`}>
            <Current />
          </section>
        </main>
      </div>
      <CompanyModal open={modal === 'company'} onClose={() => setModal(null)} />
      <SessionModal open={modal === 'session'} onClose={() => setModal(null)} />
      <OutboxPanel />
    </div>
  );
}
