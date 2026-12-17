/**
 * % vigente de descuento por efectivo/débito (`GET /descuentoefv/`). Se guarda el último valor leído: si la consulta falla o no hay red,
 * se usa ese valor (o 0 si nunca se pudo leer, y entonces no se pregunta). Se vuelve a consultar cada `TTL_MS`.
 */
const TTL_MS = 5 * 60_000;
let cached: { pct: number; at: number } | null = null;

export async function cashDiscountRate(): Promise<number> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.pct;
  try {
    const { API_MODE, posnbr } = await import('../api'); // import diferido: api depende de la sesión
    if (API_MODE !== 'api' || (typeof navigator !== 'undefined' && !navigator.onLine)) return cached?.pct ?? 0;
    const pct = await posnbr.descuentoEfectivo();
    cached = { pct, at: Date.now() };
    return pct;
  } catch {
    return cached?.pct ?? 0;
  }
}

/** Solo para pruebas. */
export const resetCashDiscountRate = () => { cached = null; };
