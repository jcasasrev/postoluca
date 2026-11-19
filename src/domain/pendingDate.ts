const timeFmt = new Intl.DateTimeFormat('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false });
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const day = (d: Date) => `${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]}`;

/**
 * Fecha de una venta pendiente. El servidor manda la emisión como fecha sin hora (`2026-11-17T00:00:00.000Z`, medianoche UTC):
 * se toma tal cual, sin convertir de zona (en México daría el día anterior). Las fechas con hora (ventas locales) sí van en hora local.
 * Fecha sin hora: «Hoy» o «17 nov»; con hora: la hora si es de hoy, o «17 nov 14:30».
 */
export function pendingStamp(iso: string, now: Date = new Date()): string {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})(?:T00:00:00(?:\.0+)?Z?)?$/.exec(iso.trim());
  const sameDay = (d: Date) => d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  if (dateOnly) {
    const d = new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
    return sameDay(d) ? 'Hoy' : day(d);
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return sameDay(d) ? timeFmt.format(d) : `${day(d)} ${timeFmt.format(d)}`;
}
