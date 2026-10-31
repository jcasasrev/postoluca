let tail: Promise<unknown> = Promise.resolve();

/**
 * Ejecuta una operación de negocio en serie: dos operaciones sobre el mismo turno, saldo o inventario nunca se
 * intercalan, así que no hay importes perdidos por lecturas obsoletas ni dobles registros por doble clic.
 *
 * Limitación conocida: no revierte escrituras si una falla a mitad de la operación (se probó una transacción Dexie, pero
 * se cierra antes de tiempo con funciones `async` nativas). El BFF real debe aportar la atomicidad definitiva.
 * No es reentrante: una operación serializada no debe esperar a otra.
 */
export function atomic<T>(work: () => Promise<T>): Promise<T> {
  const run = tail.then(work, work);
  tail = run.catch(() => undefined);
  return run;
}
