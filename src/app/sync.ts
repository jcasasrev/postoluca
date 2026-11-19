import { API_MODE, catalogSource, posnbr } from '../api';
import { syncCatalog } from '../data/catalogSync';
import { syncCartera } from '../data/carteraSync';
import { syncCustomers } from '../data/customerSync';
import { drain } from '../data/outbox';
import { db } from '../data/db';
import { seedModalityFolios } from '../data/repositories/folio.repo';
import { useSession } from '../stores/session';
import { activeBranchKey, useCompany } from '../stores/company';
import { useConnection } from '../stores/connection';
import { useToast, useUi } from '../stores/ui';

/**
 * Folios de la modalidad de la sesión. Al recargar la pestaña se restauran desde la sesión; con conexión se vuelven a leer del backend
 * porque el POS antiguo comparte la serie: el contador local solo avanza, nunca retrocede.
 */
export async function refreshModalityFolios(): Promise<void> {
  const m = useSession.getState().user?.modality;
  if (!m) return;
  const { companyId } = catalogSource();
  const branch = activeBranchKey();
  await seedModalityFolios(companyId, branch, { sale: m.saleFolio, return: m.returnFolio, pending: m.pendingFolio });
  if (API_MODE !== 'api' || !navigator.onLine) return;
  try {
    const fresh = await posnbr.modalidad(m.code);
    await seedModalityFolios(companyId, branch, { sale: fresh.saleFolio, return: fresh.returnFolio, pending: fresh.pendingFolio });
  } catch { /* sin conexión o backend caído: sigue el contador local */ }
}

/**
 * Datos reales de la empresa (razón social, RFC, régimen, domicilio, apodo). Conserva id, series y sucursales locales; sin conexión o con
 * error queda la caché. Devuelve true si se actualizó.
 */
export async function syncEmpresaNow(): Promise<boolean> {
  if (API_MODE !== 'api') return false;
  try {
    const data = await posnbr.empresa();
    const { companyId } = catalogSource();
    const cur = await db.companies.get(companyId);
    if (!cur) return false;
    const { regime: _r, zip: _z, address: _a, ...rest } = cur;
    await db.companies.put({ ...rest, csd: '', promoText: '', ...data });
    await useCompany.getState().load();
    return true;
  } catch {
    return false;
  }
}

/** Trae la cartera (cuentas por cobrar) del backend. Devuelve true si se actualizó; si falla, queda la caché local. */
export async function syncCarteraNow(): Promise<boolean> {
  if (API_MODE !== 'api') return false;
  const src = catalogSource();
  return (await syncCartera(posnbr, src.companyId, src.kosu)).ok;
}

/** Trae el catálogo del backend a Dexie. Si falla, el catálogo local sigue sirviendo (offline-first). */
export async function syncCatalogNow(): Promise<void> {
  if (API_MODE !== 'api') return;
  const { show } = useToast.getState();
  await refreshModalityFolios();
  await syncEmpresaNow();
  const src = catalogSource();
  const [r, c] = await Promise.all([
    syncCatalog(posnbr, { ...src, branch: activeBranchKey() }),
    syncCustomers(posnbr, src.companyId)
  ]);
  await syncCarteraNow(); // después de clientes: fija sus saldos
  if (r.ok && c.ok) show(`Catálogo actualizado: ${r.count} artículos, ${c.count} clientes.`);
  else if (r.ok) show(`Catálogo actualizado: ${r.count} artículos. No se pudieron actualizar los clientes; se usa la lista local.`, 'warn');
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
  const r = await drain({ force: true });
  if (r.rejected.length) {
    show(`${r.rejected.length} ${r.rejected.length === 1 ? 'operación fue rechazada' : 'operaciones fueron rechazadas'} por el sistema actual. Revísalas una a una.`, 'warn');
    useUi.getState().setOutboxOpen(true);
  } else if (r.stalled === 'unauthorized') {
    show('La sesión venció: vuelve a iniciar sesión; las ventas siguen guardadas y se enviarán después.', 'warn');
  } else if (r.stalled) {
    show(r.stalled === 'network' ? 'Sin respuesta del servidor: las ventas se enviarán en cuanto responda.' : 'El servidor no pudo guardar las ventas; se reintentará automáticamente.', 'warn');
  } else if (r.ok.length) {
    show(`Sincronizadas ${r.ok.length} ${r.ok.length === 1 ? 'operación' : 'operaciones'}.`);
  } else {
    show('Todo está sincronizado.');
  }
}
