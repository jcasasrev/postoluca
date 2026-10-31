import { useEffect, useState } from 'react';
import { recordMovement } from '../../data/shiftService';
import { can } from '../../domain/permissions';
import { toCents } from '../../domain/money';
import { useSession } from '../../stores/session';
import { useToast } from '../../stores/ui';
import { Modal } from '../../ui/Modal';
import { useGuard } from '../../ui/useGuard';
import { useSaleContext } from '../venta/useSaleContext';

const ERRORS = {
  authorization_required: 'Se requiere autorización de gerente.', invalid_amount: 'Captura un monto mayor a cero.',
  insufficient: 'El retiro excede el efectivo esperado en caja.', closed: 'El turno está cerrado.',
  already_open: '', missing: 'Turno inexistente.'
} as const;

export function MovementModal({ open, onClose, onSaved }: { open: boolean; onClose(): void; onSaved(): void }) {
  const ctx = useSaleContext();
  const authorize = useSession((s) => s.authorize);
  const show = useToast((s) => s.show);
  const [kind, setKind] = useState<'in' | 'out'>('out');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const privileged = can(ctx.user.role, 'cash_movement');

  useEffect(() => { if (open) { setKind('out'); setAmount(''); setReason(''); setPin(''); setError(''); } }, [open]);

  const [save, saving] = useGuard(async () => {
    if (!privileged && !authorize(pin)) { setError('PIN de supervisor incorrecto.'); return; }
    if (!reason.trim()) { setError('Escribe el motivo del movimiento.'); return; }
    const r = await recordMovement(ctx.companyId, ctx.branchKey, {
      kind, amount: toCents(amount), reason: reason.trim(), authorizedBy: privileged ? ctx.user.name : 'Supervisor'
    });
    if (!r.ok) { setError(ERRORS[r.reason]); return; }
    show(kind === 'out' ? 'Retiro registrado.' : 'Ingreso registrado.');
    onSaved();
    onClose();
  });

  return (
    <Modal
      open={open} onClose={onClose} title="Movimiento de caja" sub="Retiros e ingresos de efectivo con autorización."
      footer={<>
        <button className="btn btn-outline" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" id="saveMovement" disabled={saving} onClick={save}>Registrar</button>
      </>}
    >
      <div className="return-resolution" role="group" aria-label="Tipo de movimiento">
        <button type="button" className={kind === 'out' ? 'is-active' : ''} onClick={() => setKind('out')}>Retiro</button>
        <button type="button" className={kind === 'in' ? 'is-active' : ''} onClick={() => setKind('in')}>Ingreso</button>
      </div>
      <label className="field"><span>Monto</span>
        <span className="money-input"><span>$</span><input id="movementAmount" type="number" min="0" step="0.01" value={amount} onChange={(e) => { setAmount(e.target.value); setError(''); }} /></span>
      </label>
      <label className="field"><span>Motivo</span>
        <input className="text-input" id="movementReason" placeholder="Ej. Retiro a bóveda" value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      {!privileged && (
        <label className="field"><span>PIN de supervisor</span>
          <input className="text-input pin-input" id="movementPin" type="password" inputMode="numeric" maxLength={4} placeholder="••••" autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value)} />
        </label>
      )}
      {error && <p className="login-message" role="alert">{error}</p>}
    </Modal>
  );
}
