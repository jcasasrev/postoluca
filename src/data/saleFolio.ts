import { useConnection } from '../stores/connection';
import { db } from './db';
import { drain } from './outbox';
import { repos } from './repositories';

/** Tiempo máximo que el cajero espera la respuesta del servidor antes de imprimir con el folio local. */
export const NUDO_WAIT_MS = 8000;

/**
 * Folio que se imprime en el ticket de una venta recién registrada: el `nudo` que asigna el servidor al grabarla.
 * Con conexión, envía la venta de inmediato y espera la respuesta (hasta `timeoutMs`). Sin conexión, si el servidor falla
 * o tarda, devuelve el folio local para no detener la venta; la venta sigue en la outbox y se envía después.
 */
export async function printableFolio(companyId: string, saleId: string, timeoutMs = NUDO_WAIT_MS): Promise<{ folio: string; fromServer: boolean }> {
  const local = { folio: saleId, fromServer: false };
  if (!useConnection.getState().online) return local;
  const key = `sale:${companyId}:${saleId}`;
  const attempt = async (): Promise<string | undefined> => {
    // Dos vueltas: una corrida que ya estaba en curso pudo empezar antes de que esta venta entrara a la cola.
    for (let i = 0; i < 2; i++) {
      await drain();
      const nudo = (await repos.sale.byId(companyId, saleId))?.nudo;
      if (nudo) return nudo;
      const row = await db.outbox.where('idempotencyKey').equals(key).first();
      if (!row || row.status !== 'pending' || row.attempts) return undefined; // ya respondió (sin nudo), se rechazó o falló
    }
    return undefined;
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const nudo = await Promise.race([
      attempt(),
      new Promise<undefined>((resolve) => { timer = setTimeout(() => resolve(undefined), timeoutMs); })
    ]);
    return nudo ? { folio: nudo, fromServer: true } : local;
  } catch {
    return local;
  } finally {
    clearTimeout(timer);
  }
}
