import { useEffect } from 'react';
import { API_MODE, catalogSource, posnbr } from '../api';
import { createCorteSender } from '../data/corteSender';
import { requestDrain, setCorteSender, setDrainListener, setPaymentSender, setPedidoSender, setRecepcionSender, setReturnSender, setSaleSender, setTurnoProvider } from '../data/outbox';
import { createPaymentSender } from '../data/paymentSender';
import { createPedidoSender } from '../data/pedidoSender';
import { createRecepcionSender } from '../data/recepcionSender';
import { createReturnSender } from '../data/returnSender';
import { createSaleSender } from '../data/saleSender';
import { useConnection } from '../stores/connection';
import { useSession } from '../stores/session';
import { useToast, useUi } from '../stores/ui';
import { syncCarteraNow, syncNow } from './sync';

const RETRY_EVERY_MS = 60_000;

/**
 * Sincronización automática (AGENTS.md §14.3): con el backend real las ventas se graban en la base de datos en segundo plano;
 * se envían al registrarlas, al recuperar la conexión, al iniciar la app y cada minuto mientras haya pendientes.
 */
export function useAutoSync(): void {
  useEffect(() => {
    if (API_MODE !== 'api') return;
    const context = () => {
      const m = useSession.getState().user?.modality;
      const { kosu, kobo } = catalogSource();
      return { kosu, kobo, caja: m?.register ?? '', modalidad: m?.code ?? '' };
    };
    setSaleSender(createSaleSender({ crearVenta: (body, key) => posnbr.crearVenta(body, key), context }));
    setPaymentSender(createPaymentSender({ crearPago: (body, key) => posnbr.crearPago(body, key), context, refreshCartera: syncCarteraNow }));
    setReturnSender(createReturnSender({ crearDevolucion: (body, key) => posnbr.crearDevolucion(body, key), context }));
    setPedidoSender(createPedidoSender({ crearPedido: (body, key) => posnbr.crearPedido(body, key), context }));
    setRecepcionSender(createRecepcionSender({ crearRecepcion: (body, key) => posnbr.crearRecepcion(body, key), context }));
    setCorteSender(createCorteSender({ crearCorte: (body, key) => posnbr.crearCorte(body, key), context }));
    setTurnoProvider(() => useSession.getState().user?.turno?.id);
    setDrainListener((r) => {
      if (r.stalled === 'unauthorized') useToast.getState().show('La sesión venció: inicia sesión de nuevo para enviar las operaciones pendientes.', 'warn');
      else if (r.rejected.length) {
        useToast.getState().show(`${r.rejected.length} ${r.rejected.length === 1 ? 'operación fue rechazada' : 'operaciones fueron rechazadas'} por el servidor. Revísalas en Sincronización.`, 'warn');
        useUi.getState().setOutboxOpen(true);
      }
    });
    requestDrain(500); // al iniciar: lo que haya quedado pendiente de la sesión anterior
    const timer = setInterval(() => { const s = useConnection.getState(); if (s.online && s.pending > 0) requestDrain(0); }, RETRY_EVERY_MS);
    return () => { clearInterval(timer); setSaleSender(null); setPaymentSender(null); setReturnSender(null); setPedidoSender(null); setRecepcionSender(null); setCorteSender(null); setTurnoProvider(null); setDrainListener(null); };
  }, []);

  useEffect(() => {
    let was = useConnection.getState().online;
    return useConnection.subscribe((s) => {
      if (s.online && !was && s.pending > 0) void syncNow();
      was = s.online;
    });
  }, []);
}
