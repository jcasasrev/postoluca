import { db } from './db';

/**
 * `IDMAEEDO` (id del documento en el servidor) de un documento por su número (`NumeroDocumento` de la cartera = folio del POS).
 * Primero la cartera local; si no está (el documento se creó en este POS y la caché es anterior), se refresca la cartera del
 * servidor una vez y se vuelve a buscar. `undefined` si el servidor aún no lo muestra.
 */
export async function resolveIdmaeedo(companyId: string, documento: string, refreshCartera?: () => Promise<boolean>): Promise<number | string | undefined> {
  const find = async () => (await db.receivables.get([companyId, documento]))?.idmaeedo;
  const local = await find();
  if (local !== undefined && local !== null && local !== '') return local;
  if (!refreshCartera || !(await refreshCartera())) return undefined;
  const fresh = await find();
  return fresh === null || fresh === '' ? undefined : fresh;
}
