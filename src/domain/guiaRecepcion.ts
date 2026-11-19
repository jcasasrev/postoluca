/** Recepción de una guía de traslado: lo recibido por partida va de 0 a lo que trae la guía (nunca más). */
export type EstadoRecepcion = 'completa' | 'parcial' | 'sin_recibir';

export interface LineaGuia { idmaeddo: number; codigo: string; cantidad: number }

export const ESTADO_RECEPCION: Record<EstadoRecepcion, string> = { completa: 'Recibida', parcial: 'Recibida parcial', sin_recibir: 'Sin recibir' };

const round3 = (n: number) => Math.round(n * 1000) / 1000;
export const lineKey = (l: Pick<LineaGuia, 'idmaeddo' | 'codigo'>) => String(l.idmaeddo || l.codigo);

/** Interpreta lo capturado: `null` = vacío; `error` si no es un número ≥ 0 con hasta 3 decimales o excede la guía. */
export function parseRecibida(raw: string | undefined, max: number): { value: number | null; error?: string } {
  const t = (raw ?? '').trim();
  if (t === '') return { value: null };
  if (!/^\d+(\.\d{1,3})?$/.test(t)) return { value: null, error: 'Captura un número válido (0 o más).' };
  const v = round3(Number(t));
  if (v > max) return { value: v, error: `No puede ser mayor a la guía (${max}).` };
  return { value: v };
}

export interface ResultadoRecepcion {
  /** Por partida (clave `lineKey`): cantidad válida o `null`. */
  recibidas: Record<string, number | null>;
  errores: Record<string, string>;
  /** Todas las partidas tienen una cantidad válida. */
  completo: boolean;
  esperadas: number;
  recibidasTotal: number;
  faltantes: number;
  estado: EstadoRecepcion;
  /** Hay faltantes: se exige motivo. */
  requiereMotivo: boolean;
}

export function evaluarRecepcion(lineas: LineaGuia[], capturado: Record<string, string>): ResultadoRecepcion {
  const recibidas: Record<string, number | null> = {};
  const errores: Record<string, string> = {};
  let esperadas = 0; let recibidasTotal = 0; let completo = lineas.length > 0;
  for (const l of lineas) {
    const k = lineKey(l);
    const r = parseRecibida(capturado[k], l.cantidad);
    esperadas += l.cantidad;
    if (r.error) { errores[k] = r.error; completo = false; recibidas[k] = null; continue; }
    recibidas[k] = r.value;
    if (r.value === null) completo = false; else recibidasTotal += r.value;
  }
  esperadas = round3(esperadas); recibidasTotal = round3(recibidasTotal);
  const faltantes = round3(esperadas - recibidasTotal);
  const estado: EstadoRecepcion = recibidasTotal === 0 ? 'sin_recibir' : faltantes > 0 ? 'parcial' : 'completa';
  return { recibidas, errores, completo, esperadas, recibidasTotal, faltantes, estado, requiereMotivo: completo && faltantes > 0 };
}
