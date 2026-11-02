import { API_MODE, catalogSource, posnbr } from '../api';
import { syncCatalog } from '../data/catalogSync';
import { drain } from '../data/outbox';
import { activeBranchKey } from '../stores/company';
import { useConnection } from '../stores/connection';
import { useToast, useUi } from '../stores/ui';

/** Trae el catálogo del backend a Dexie. Si falla, el catálogo local sigue sirviendo (offline-first). */
export async function syncCatalogNow(): Promise<void> {
  if (API_MODE !== 'api') return;
  const { show } = useToast.getState();
  const r = await syncCatalog(posnbr, { ...catalogSource(), branch: activeBranchKey() });
  if (r.ok) show(`Catálogo actualizado: ${r.count} artículos.`);
  else show('No se pudo actualizar el catálogo; se usa el catálogo local.', 'warn');
}

/** Sincroniza la cola. Los rechazos del sistema actual nunca se descartan: se muestran uno a uno en el panel. */
export async function syncNow(): Promise<void> {
  const { show } = useToast.getState();
  if (!useConnection.getState().online) {
    show('Sin conexión: la cola se envía al reconectar.', 'warn');
    return;
  }
  await syncCatalogNow();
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
