import { useEffect, useRef, useState } from 'react';
import { createLayaway } from '../../data/creditService';
import { repos } from '../../data/repositories';
import type { Customer, Layaway } from '../../data/types';
import { minLayawayDeposit } from '../../domain/layaway';
import { formatMoney, toCents } from '../../domain/money';
import type { TenderMethod } from '../../domain/payment';
import { useCart } from '../../stores/cart';
import { useShift } from '../../stores/shift';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { useGuard } from '../../ui/useGuard';
import { useCartTotals } from './useCartTotals';
import { useSaleContext } from './useSaleContext';

const dateFmt = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' });

export function LayawayModal({ open, onClose, onPickCustomer, onDone }: { open: boolean; onClose(): void; onPickCustomer(): void; onDone(): void }) {
  const ctx = useSaleContext();
  const { lines, customerId, clear } = useCart();
  const [customer, setCustomer] = useState<Customer | undefined>();
  const [deposit, setDeposit] = useState('');
  const [term, setTerm] = useState<'90' | 'date'>('90');
  const [date, setDate] = useState('');
  const [method, setMethod] = useState<TenderMethod>('cash');
  const [error, setError] = useState('');
  const [done, setDone] = useState<Layaway | null>(null);
  const { total } = useCartTotals();
  const minimum = minLayawayDeposit(total);
  const totalRef = useRef(total);
  totalRef.current = total;

  // Reinicia el formulario solo al abrir: clear() cambia el cliente al terminar y no debe borrar la vista de éxito.
  useEffect(() => {
    if (!open) return;
    setDone(null); setError(''); setTerm('90'); setDate(''); setMethod('cash');
    setDeposit((minLayawayDeposit(totalRef.current) / 100).toFixed(2));
  }, [open]);
  useEffect(() => {
    if (open) void repos.customer.byId(ctx.companyId, customerId).then(setCustomer);
  }, [open, ctx.companyId, customerId]);

  const dueText = term === '90' ? dateFmt.format(new Date(Date.now() + 90 * 86400000)) : date ? dateFmt.format(new Date(date + 'T12:00:00')) : 'Elige una fecha';
  const dep = toCents(deposit);

  const [confirm, confirming] = useGuard(async () => {
    if (term === 'date' && !date) { setError('Elige la fecha límite del apartado.'); return; }
    const r = await createLayaway({
      companyId: ctx.companyId, branch: ctx.branchKey, cashier: ctx.user.name, customerId, lines, deposit: dep, method,
      termDays: 90, dueDate: term === 'date' ? date : undefined
    });
    if (!r.ok) {
      setError(r.reason === 'deposit' ? `El anticipo mínimo es el 20%: ${formatMoney(r.minimum)}.`
        : r.reason === 'customer_required' ? 'Un apartado requiere un cliente identificado.'
        : r.reason === 'stock' ? 'Stock insuficiente para reservar el inventario.'
        : r.reason === 'shift_closed' ? 'Abre un turno para registrar el anticipo.'
        : r.reason === 'exceeds' ? 'El anticipo no puede exceder el total.' : 'El ticket está vacío.');
      return;
    }
    await useShift.getState().load(ctx.companyId);
    clear();
    setDone(r.layaway);
    onDone();
  });

  const customerMissing = customerId === 'public';

  return (
    <Modal open={open} onClose={onClose} title={done ? 'Apartado creado' : 'Nuevo apartado'} sub={done ? undefined : `${ctx.branch?.register}, turno ${ctx.shift?.number}`} className="layaway-modal">
      {done ? (
        <div className="success-view">
          <span className="success-mark"><Icon name="i-check" /></span>
          <h3>Apartado creado</h3>
          <p className="success-sub">{done.id} en {ctx.branch?.register}.</p>
          <strong className="success-amount">{formatMoney(done.total)}</strong>
          <div className="success-rows">
            <div><span>Anticipo recibido</span><strong>{formatMoney(done.deposit)}</strong></div>
            <div><span>Saldo pendiente</span><strong>{formatMoney(done.balance)}</strong></div>
            <div><span>Fecha límite</span><strong>{dateFmt.format(new Date(done.dueDate + 'T12:00:00'))}</strong></div>
            <div><span>Inventario</span><strong>{done.lines.reduce((s, l) => s + l.qty, 0)} piezas reservadas</strong></div>
          </div>
          <div className="modal-actions"><button className="btn btn-primary" id="layawayDone" onClick={onClose}>Cerrar</button></div>
        </div>
      ) : (
        <div>
          <div className="layaway-customer">
            <strong>{customer?.name ?? 'Público en general'}</strong>
            <span>{customer?.rfc || 'Sin RFC'}{customer?.phone ? ' · ' + customer.phone : ''}</span>
          </div>
          {customerMissing && <div className="callout" role="alert"><Icon name="i-alert" /><p>Un apartado requiere un cliente identificado (con teléfono para dar seguimiento).</p></div>}
          <div className="layaway-summary">
            <div><span>Total del apartado</span><strong>{formatMoney(total)}</strong></div>
            <div><span>Anticipo mínimo 20%</span><strong>{formatMoney(minimum)}</strong></div>
            <div><span>Saldo a liquidar</span><strong>{formatMoney(Math.max(0, total - dep))}</strong></div>
          </div>
          <div className="form-grid layaway-fields">
            <label className="field"><span>Anticipo</span>
              <span className="money-input"><span>$</span><input id="layawayDeposit" type="number" min="0" step="0.01" value={deposit} onChange={(e) => { setDeposit(e.target.value); setError(''); }} /></span>
            </label>
            <label className="field"><span>Plazo</span>
              <select className="text-input" value={term} onChange={(e) => setTerm(e.target.value as '90' | 'date')}>
                <option value="90">90 días</option><option value="date">Fecha específica</option>
              </select>
            </label>
            {term === 'date' && <label className="field"><span>Fecha límite</span><input className="text-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>}
            <label className="field"><span>Forma de pago del anticipo</span>
              <select className="text-input" value={method} onChange={(e) => setMethod(e.target.value as TenderMethod)}>
                <option value="cash">Efectivo</option><option value="card">Tarjeta</option><option value="transfer">Transferencia</option>
              </select>
            </label>
            <div className="layaway-due"><span>Vence</span><strong>{dueText}</strong></div>
          </div>
          {error && <p className="login-message" role="alert">{error}</p>}
          <div className="callout"><Icon name="i-info" /><p>El anticipo se registra en la caja y el inventario queda reservado. El saldo se puede liquidar en pagos parciales sin mora.</p></div>
          <footer className="modal-actions">
            <button className="btn btn-outline" onClick={onClose}>Cancelar</button>
            {customerMissing
              ? <button className="btn btn-primary" onClick={() => { onClose(); onPickCustomer(); }}>Elegir cliente</button>
              : <button className="btn btn-primary" id="confirmLayaway" disabled={confirming} onClick={confirm}>Crear apartado</button>}
          </footer>
        </div>
      )}
    </Modal>
  );
}
