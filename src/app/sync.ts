import { drain } from '../data/outbox';
import { useConnection } from '../stores/connection';
import { useToast, useUi } from '../stores/ui';

/** Sincroniza la cola. Los rechazos del sistema actual nunca se descartan: se muestran uno a uno en el panel. */
export async function syncNow(): Promise<void> {
  const { show } = useToast.getState();
  if (!useConnection.getState().online) {
    show('Sin conexión: la cola se envía al reconectar.', 'warn');
    return;
  }
  const r = await drain();
  if (r.rejected.length) {
    show(`${r.rejected.length} ${r.rejected.length === 1 ? 'operación fue rechazada' : 'operaciones fueron rechazadas'} por el sistema actual. Revísalas una a una.`, 'warn');
    useUi.getState().setOutboxOpen(true);
  } else if (r.ok.length) {
    show(`Sincronizadas ${r.ok.length} ${r.ok.length === 1 ? 'operación' : 'operaciones'}.`);
  } else {
    show('Todo está sincronizado.');
  }
}
