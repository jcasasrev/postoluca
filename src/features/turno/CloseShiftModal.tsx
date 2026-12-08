import { useEffect, useState } from 'react';
import { printer } from '../../data/printer';
import { cutZ } from '../../data/shiftService';
import { cashDifference, countTotal, expectedCash } from '../../domain/cash';
import { formatMoney } from '../../domain/money';
import { useSession } from '../../stores/session';
import { useToast } from '../../stores/ui';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { useGuard } from '../../ui/useGuard';
import { useSaleContext } from '../venta/useSaleContext';

export function CloseShiftModal({ open, onClose, onClosed }: { open: boolean; onClose(): void; onClosed(): void }) {
  const ctx = useSaleContext();
  const authorize = useSession((s) => s.authorize);
  const show = useToast((s) => s.show);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const shift = ctx.shift;

  useEffect(() => { if (open) { setPin(''); setError(''); } }, [open]);
  const [confirm, confirming] = useGuard(async () => {
    if (!shift) return;
    const needsAuth = cashDifference(countTotal(shift.counts), expectedCash(shift)) !== 0;
    if (needsAuth && !authorize(pin)) { setError('PIN de gerente incorrecto.'); return; }
    const r = await cutZ(ctx.companyId, ctx.branchKey, { authorizedBy: needsAuth ? 'Gerente' : undefined, cashier: ctx.user.name, cashierCode: ctx.user.username });
    if (!r.ok) { setError('No se pudo cerrar el turno.'); return; }
    const printed = await printer.print([`CORTE Z - Turno ${shift.number}`, `Contado: ${formatMoney(r.counted)}`, `Esperado: ${formatMoney(r.expected)}`, `Diferencia: ${formatMoney(r.difference)}`]);
    show(printed.ok ? `Turno ${shift.number} cerrado. Corte Z emitido (se enviará al servidor).` : `Turno ${shift.number} cerrado. El corte Z no se imprimió${printed.queued ? ' (en cola)' : ''}.`, printed.ok ? undefined : 'warn');
    onClosed();
    onClose();
  });

  if (!shift) return null;

  const counted = countTotal(shift.counts);
  const diff = cashDifference(counted, expectedCash(shift));

  return (
    <Modal
      open={open} onClose={onClose} title="Cerrar turno" sub={`Corte Z de ${ctx.branch?.register}. El cierre no se puede deshacer.`}
      footer={<>
        <button className="btn btn-outline" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" id="confirmCloseShift" disabled={confirming} onClick={confirm}>Generar corte Z</button>
      </>}
    >
      <div className="close-summary">
        <div><span>Ventas del turno</span><strong>{formatMoney(shift.salesTotal)}</strong></div>
        <div><span>Contado en caja</span><strong>{formatMoney(counted)}</strong></div>
        <div><span>Diferencia</span><strong className={diff !== 0 ? 'is-diff' : ''}>{formatMoney(diff)}</strong></div>
      </div>
      {diff !== 0 && (
        <>
          <div className="callout" role="alert">
            <Icon name="i-alert" />
            <p>{diff > 0 ? `Sobran ${formatMoney(diff)}` : `Faltan ${formatMoney(-diff)}`} en caja. Se requiere autorización de gerente y la diferencia queda registrada para revisión.</p>
          </div>
          <label className="field"><span>PIN de gerente</span>
            <input className="text-input pin-input" id="managerPin" type="password" inputMode="numeric" maxLength={4} placeholder="••••" autoComplete="off" value={pin} onChange={(e) => { setPin(e.target.value); setError(''); }} />
          </label>
          <p className="inline-note"><Icon name="i-lock" />Demo: usa el PIN 1234 para autorizar el cierre.</p>
        </>
      )}
      {error && <p className="login-message" role="alert">{error}</p>}
    </Modal>
  );
}
