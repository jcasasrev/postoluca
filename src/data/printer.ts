/**
 * Cliente del servicio local de impresión ESC/POS (puerto 4888, AGENTS.md §8.5; ver `print-service/`).
 * - `VITE_PRINT_MODE=service`: imprime de verdad vía HTTP en la PC de caja.
 *   `VITE_PRINT_URL` puede ser relativa (`/print-service`): el servidor del POS la reenvía a la PC con la impresora,
 *   así tablets y celulares de la tienda imprimen ahí aunque el POS se abra por https (ver vite.config.ts).
 *   `VITE_PRINT_TOKEN` viaja en `X-Print-Token` si el servicio exige clave.
 *   `VITE_PRINT_POR_SUCURSAL=true`: cada ticket va a `<VITE_PRINT_URL>/<código>`, donde el código es la impresora fija
 *   del equipo o, si no tiene, la sucursal (KOSU) de la modalidad. En Vercel, `/print-service/<código>/*` se reenvía
 *   al túnel `impresora-<código>` de esa sucursal (ver vercel.json).
 * - cualquier otro valor (por defecto `mock`): simulador en memoria, para desarrollo y pruebas.
 * Un trabajo que no se pudo imprimir queda en cola (persistida) y nunca se descarta en silencio.
 */
import { cleanPrinterCode, getDevice } from './device';

export type PrintMode = 'service' | 'mock';
export interface PrintResult { ok: boolean; queued: boolean; error?: string }
export interface PrintOptions { openDrawer?: boolean }
export interface PrinterStatus { state: 'ready' | 'offline' | 'unavailable' | 'unknown'; printer?: string; detail?: string; columns?: number }

/** `route`: impresora destino fijada al encolar, para que un ticket atorado salga en la sucursal donde se hizo. */
interface Job { lines: string[]; openDrawer: boolean; route?: string }

const MODE: PrintMode = (import.meta.env?.VITE_PRINT_MODE as string) === 'service' ? 'service' : 'mock';
const BASE = ((import.meta.env?.VITE_PRINT_URL as string) || 'http://localhost:4888').replace(/\/+$/, '');
const TOKEN = ((import.meta.env?.VITE_PRINT_TOKEN as string) || '').trim();
const BY_BRANCH = (import.meta.env?.VITE_PRINT_POR_SUCURSAL as string) === 'true';

/** Sucursal de la sesión; la registra la app al arrancar (evita que este módulo dependa del store de sesión). */
let branchOf: () => string | undefined = () => undefined;
export const setPrintBranchSource = (fn: () => string | undefined) => { branchOf = fn; };

/** Código de la impresora destino: la fija del equipo o la de la sucursal; vacío = sin enrutar por sucursal. */
export const printRoute = (): string => (BY_BRANCH ? getDevice().printer || cleanPrinterCode(branchOf() ?? '') : '');
const baseFor = (route: string) => (route ? `${BASE}/${route}` : BASE);
const TIMEOUT_MS = 8000;
const NO_DRAWER = 'Este equipo es una terminal: no controla el cajón de dinero.';
const QUEUE_KEY = 'pos.print.queue';

let available = true; // solo simulador
let last: string[] | null = null;

const loadQueue = (): Job[] => {
  try { return JSON.parse(localStorage.getItem(QUEUE_KEY) ?? '[]') as Job[]; } catch { return []; }
};
let queue: Job[] = MODE === 'service' ? loadQueue() : [];
const persist = () => {
  if (MODE !== 'service') return;
  try { localStorage.setItem(QUEUE_KEY, JSON.stringify(queue)); } catch { /* sin storage: la cola vive en memoria */ }
};

async function call(path: string, init?: RequestInit, route = printRoute()): Promise<{ status: number; body: { ok?: boolean; error?: string } & Record<string, unknown> }> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(baseFor(route) + path, { ...init, signal: ctl.signal, headers: {
      'Content-Type': 'application/json',
      'X-Terminal': getDevice().name,
      ...(TOKEN ? { 'X-Print-Token': TOKEN } : {})
    } });
    const body = await res.json().catch(() => ({}));
    return { status: res.status, body };
  } finally {
    clearTimeout(timer);
  }
}

/** Envía un trabajo; `fatal` = el servicio lo rechazó por contenido inválido y reintentar no sirve. */
async function send(job: Job): Promise<{ ok: boolean; fatal?: boolean; error?: string }> {
  if (MODE === 'mock') {
    if (!available) return { ok: false };
    last = job.lines;
    return { ok: true };
  }
  try {
    const payload = { lines: job.lines, openDrawer: job.openDrawer };
    const { status, body } = await call('/print/ticket', { method: 'POST', body: JSON.stringify(payload) }, job.route ?? printRoute());
    if (status === 200 && body.ok) { last = job.lines; return { ok: true }; }
    return { ok: false, fatal: status >= 400 && status < 500, error: body.error ?? `Error ${status}` };
  } catch {
    return { ok: false, error: 'El servicio de impresión no responde.' };
  }
}

export const printer = {
  mode: MODE as PrintMode,

  async print(lines: string[], opts: PrintOptions = {}): Promise<PrintResult> {
    // Una terminal (tablet, celular, PC de piso) imprime en la caja pero nunca abre su cajón.
    const route = printRoute();
    const job: Job = { lines, openDrawer: opts.openDrawer === true && getDevice().role === 'caja', ...(route ? { route } : {}) };
    const r = await send(job);
    if (r.ok) return { ok: true, queued: false };
    if (r.fatal) return { ok: false, queued: false, error: r.error };
    queue.push(job); persist();
    return { ok: false, queued: true, error: r.error };
  },

  /** Reintenta los trabajos atorados en orden; se detiene en el primer fallo. Devuelve cuántos imprimió. */
  async retry(): Promise<number> {
    let printed = 0;
    while (queue.length) {
      const r = await send(queue[0]);
      if (!r.ok && !r.fatal) break;
      queue.shift(); // impreso, o inválido (se descarta solo si el servicio lo rechaza por contenido)
      if (r.ok) printed++;
      persist();
    }
    return printed;
  },

  /** Estado real de la impresora según el servicio local. */
  async status(): Promise<PrinterStatus> {
    if (MODE === 'mock') return { state: available ? 'ready' : 'offline', printer: 'POS80 (simulada)' };
    try {
      const { body } = await call('/health');
      const b = body as { ready?: boolean; state?: string; printer?: string; detail?: string; columns?: number };
      return { state: b.ready ? 'ready' : 'offline', printer: b.printer, columns: b.columns, detail: b.detail ?? (b.ready ? undefined : b.state) };
    } catch {
      return { state: 'unavailable', detail: 'El servicio de impresión no responde.' };
    }
  },

  async testPage(): Promise<PrintResult> {
    if (MODE === 'mock') return { ok: available, queued: false };
    try {
      const { body } = await call('/print/test', { method: 'POST', body: '{}' });
      return { ok: body.ok === true, queued: false, error: body.error };
    } catch {
      return { ok: false, queued: false, error: 'El servicio de impresión no responde.' };
    }
  },

  /** Abre el cajón sin imprimir (requiere permiso en la UI, §6.3). */
  async openDrawer(): Promise<PrintResult> {
    if (getDevice().role !== 'caja') return { ok: false, queued: false, error: NO_DRAWER };
    if (MODE === 'mock') return { ok: available, queued: false };
    try {
      const { body } = await call('/drawer/open', { method: 'POST', body: '{}' });
      return { ok: body.ok === true, queued: false, error: body.error };
    } catch {
      return { ok: false, queued: false, error: 'El servicio de impresión no responde.' };
    }
  },

  /** Impresora a la que va este equipo ahora (para mostrarla en pantalla); vacío = la única configurada. */
  route: () => printRoute(),

  setAvailable(value: boolean) { available = value; },
  isAvailable: () => available,
  queueLength: () => queue.length,
  lastTicket: () => last,
  reset() { available = true; queue = []; last = null; persist(); }
};
