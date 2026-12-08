import { useEffect, useState } from 'react';
import { cleanDeviceName, getDevice, setDevice, type DeviceRole } from '../data/device';
import { useCompany } from '../stores/company';
import { useSession } from '../stores/session';
import { useToast } from '../stores/ui';
import { Modal } from '../ui/Modal';

/** Nombre y rol de este equipo en la impresión compartida; requiere PIN de gerente y queda en auditoría. */
export function DeviceModal({ open, onClose }: { open: boolean; onClose(): void }) {
  const authorize = useSession((s) => s.authorize);
  const companyId = useCompany((s) => s.companyId);
  const show = useToast((s) => s.show);
  const [name, setName] = useState('');
  const [role, setRole] = useState<DeviceRole>('caja');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const d = getDevice();
    setName(d.name); setRole(d.role); setPin(''); setError('');
  }, [open]);

  const save = async () => {
    if (!cleanDeviceName(name)) { setError('Escribe un nombre para este equipo.'); return; }
    if (!authorize(pin)) { setError('PIN de gerente incorrecto.'); return; }
    const d = await setDevice({ name, role }, { companyId, user: useSession.getState().user?.name ?? '', authorizedBy: 'Gerente' });
    show(`Equipo guardado: ${d.name} · ${d.role === 'caja' ? 'Caja' : 'Terminal'}.`);
    onClose();
  };

  return (
    <Modal
      open={open} onClose={onClose} title="Este equipo"
      sub="Todos los equipos imprimen en la impresora de la caja. Solo la caja abre el cajón de dinero."
      footer={<>
        <button className="btn btn-outline" onClick={onClose}>Volver</button>
        <button className="btn btn-primary" id="deviceSave" onClick={() => void save()}>Guardar</button>
      </>}
    >
      <label className="field"><span>Nombre del equipo</span>
        <input className="text-input" id="deviceName" maxLength={40} value={name} placeholder="Tablet piso 1" onChange={(e) => { setName(e.target.value); setError(''); }} />
      </label>
      <label className="field"><span>Uso</span>
        <select className="text-input" id="deviceRole" value={role} onChange={(e) => setRole(e.target.value as DeviceRole)}>
          <option value="caja">Caja: imprime y abre el cajón</option>
          <option value="terminal">Terminal (tablet, celular, PC de piso): solo imprime</option>
        </select>
      </label>
      <label className="field"><span>PIN de gerente</span>
        <input className="text-input pin-input" id="devicePin" type="password" inputMode="numeric" maxLength={4} placeholder="••••" autoComplete="off" value={pin} onChange={(e) => { setPin(e.target.value); setError(''); }} />
      </label>
      {error && <p className="login-message" role="alert">{error}</p>}
    </Modal>
  );
}
