import { useEffect, useState } from 'react';
import { adjustInventory } from '../../data/transferService';
import type { ProductRecord, Warehouse } from '../../data/types';
import { can } from '../../domain/permissions';
import { useSession } from '../../stores/session';
import { useToast } from '../../stores/ui';
import { Modal } from '../../ui/Modal';
import { useSaleContext } from '../venta/useSaleContext';

const ERRORS = {
  reason_required: 'Escribe el motivo del ajuste.', authorization_required: 'Se requiere autorización de gerente.',
  not_found: 'Producto inexistente.', negative: 'El ajuste dejaría el stock en negativo; está bloqueado.', invalid: 'Captura una cantidad distinta de cero.'
} as const;

export function AdjustModal({ product, warehouse, onClose, onDone }: { product: ProductRecord | null; warehouse: Warehouse; onClose(): void; onDone(): Promise<void> }) {
  const ctx = useSaleContext();
  const authorize = useSession((s) => s.authorize);
  const show = useToast((s) => s.show);
  const [delta, setDelta] = useState('');
  const [reason, setReason] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const privileged = can(ctx.user.role, 'adjust_inventory');

  useEffect(() => { if (product) { setDelta(''); setReason(''); setPin(''); setError(''); } }, [product]);

  const save = async () => {
    if (!product) return;
    if (!privileged && !authorize(pin)) { setError('PIN de gerente incorrecto.'); return; }
    const r = await adjustInventory({
      companyId: ctx.companyId, warehouse, productId: product.id, delta: Math.trunc(Number(delta)), reason,
      authorizedBy: privileged ? ctx.user.name : 'Gerente', user: ctx.user.name
    });
    if (!r.ok) { setError(ERRORS[r.reason]); return; }
    show(`Ajuste aplicado a ${product.name}.`);
    await onDone();
    onClose();
  };

  return (
    <Modal
      open={product !== null} onClose={onClose} title="Ajuste de inventario" sub={product ? `${product.name} · stock actual ${product.stock[warehouse]}` : ''}
      footer={<>
        <button className="btn btn-outline" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" id="saveAdjust" onClick={save}>Aplicar ajuste</button>
      </>}
    >
      <label className="field"><span>Diferencia (+ entrada, − salida)</span>
        <input className="text-input" id="adjustDelta" type="number" step="1" value={delta} onChange={(e) => { setDelta(e.target.value); setError(''); }} />
      </label>
      <label className="field"><span>Motivo</span>
        <input className="text-input" id="adjustReason" placeholder="Ej. Merma, conteo físico" value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      {!privileged && (
        <label className="field"><span>PIN de gerente</span>
          <input className="text-input pin-input" type="password" inputMode="numeric" maxLength={4} placeholder="••••" autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value)} />
        </label>
      )}
      {error && <p className="login-message" role="alert">{error}</p>}
    </Modal>
  );
}
