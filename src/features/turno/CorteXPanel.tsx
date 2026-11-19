import { useEffect, useState } from 'react';
import { printer } from '../../data/printer';
import { cutX, type ShiftReport } from '../../data/shiftService';
import { formatMoney } from '../../domain/money';
import { useToast } from '../../stores/ui';
import { Icon } from '../../ui/Icon';
import { SidePanel } from '../../ui/SidePanel';
import { useSaleContext } from '../venta/useSaleContext';

const dateFmt = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short', hour12: false });

export function CorteXPanel({ open, onClose }: { open: boolean; onClose(): void }) {
  const ctx = useSaleContext();
  const show = useToast((s) => s.show);
  const [r, setR] = useState<ShiftReport | null>(null);

  useEffect(() => {
    if (open) void cutX(ctx.companyId, ctx.branchKey).then(setR);
  }, [open, ctx.companyId, ctx.branchKey]);

  const print = async () => {
    if (!r) return;
    const res = await printer.print([
      'CORTE X', ctx.company.legal, `${ctx.branch?.name}, ${ctx.branch?.register}`, `Turno ${r.number}`,
      `Ventas: ${formatMoney(r.sales)}`, `Tickets: ${r.tickets}`, `Efectivo: ${formatMoney(r.cash)}`,
      `Tarjeta: ${formatMoney(r.card)}`, `Transferencia: ${formatMoney(r.transfer)}`,
      `Efectivo esperado: ${formatMoney(r.expectedCash)}`
    ]);
    show(res.ok ? 'Corte X enviado a POS80.' : res.queued ? 'Impresora no disponible: corte en cola.' : `No se pudo imprimir el corte: ${res.error ?? 'error desconocido'}`, res.ok ? undefined : 'warn');
  };

  return (
    <SidePanel
      open={open} onClose={onClose} title="Corte X" sub="Informativo, no cierra el turno"
      footer={<>
        <button className="btn btn-outline" onClick={onClose}>Cerrar</button>
        <button className="btn btn-primary" onClick={print}><Icon name="i-printer" />Imprimir corte</button>
      </>}
    >
      {r && (
        <div className="receipt-preview">
          <div className="receipt-center">
            <strong>{ctx.company.short}</strong>
            <span>RFC {ctx.company.rfc}</span>
            <span>{ctx.branch?.name}, {ctx.branch?.register}</span>
            <span>Turno {r.number}, {ctx.user.name}</span>
            <span>{dateFmt.format(new Date())}</span>
          </div>
          <div className="receipt-rule" />
          <div className="receipt-row"><span>Corte X</span><b>#{r.number}</b></div>
          <div className="receipt-row"><span>Ventas del turno</span><b>{formatMoney(r.sales)}</b></div>
          <div className="receipt-row"><span>Tickets</span><b>{r.tickets}</b></div>
          <div className="receipt-row"><span>Efectivo</span><b>{formatMoney(r.cash)}</b></div>
          <div className="receipt-row"><span>Tarjeta</span><b>{formatMoney(r.card)}</b></div>
          <div className="receipt-row"><span>Transferencia</span><b>{formatMoney(r.transfer)}</b></div>
          {r.credit > 0 && <div className="receipt-row"><span>Crédito</span><b>{formatMoney(r.credit)}</b></div>}
          <div className="receipt-rule" />
          <div className="receipt-row total"><span>Total cobrado</span><b>{formatMoney(r.cash + r.card + r.transfer + r.credit)}</b></div>
          <div className="receipt-row"><span>Efectivo esperado</span><b>{formatMoney(r.expectedCash)}</b></div>
          <div className="receipt-rule dashed" />
          <p className="receipt-note">Corte informativo. El turno continúa abierto.<br />Impreso en 75 mm, área de 60 mm, 40 columnas.</p>
        </div>
      )}
    </SidePanel>
  );
}
