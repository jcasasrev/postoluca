/** Días de crédito del cliente según su condición (`'Crédito 30 días'` → 30; `'Contado'` o vacío → 0). Público en general = 0. */
export const customerDays = (terms?: string): number => Number(terms?.match(/\d+/)?.[0] ?? 0);

/** Días naturales de hoy a una fecha `AAAA-MM-DD` (nunca negativo). */
export const daysUntil = (date: string, now = Date.now()): number => {
  const t = Date.parse(`${date.slice(0, 10)}T00:00:00Z`);
  return Number.isFinite(t) ? Math.max(0, Math.round((t - Date.parse(new Date(now).toISOString().slice(0, 10) + 'T00:00:00Z')) / 86400000)) : 0;
};
