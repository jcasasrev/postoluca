import { db } from '../db';
import type { BranchKey } from '../types';

export type FolioType = 'sale' | 'invoice' | 'return' | 'layaway' | 'payment' | 'transfer' | 'pending' | 'order' | 'reception' | 'cut';

export interface FolioRepository {
  next(companyId: string, branch: BranchKey, type: FolioType): Promise<string>;
  peek(companyId: string, branch: BranchKey, type: FolioType): Promise<string>;
}

/** Ancho del folio de venta pendiente y de pedido a otra bodega (igual que el `NumDocumento` del servidor). Los pedidos y las recepciones de guías llevan su propio consecutivo por empresa. */
export const PENDING_WIDTH = 10;
const COMPANY_WIDE: FolioType[] = ['return', 'layaway', 'payment', 'transfer', 'order', 'reception', 'cut'];
const SERIES: Record<'return' | 'layaway' | 'payment' | 'transfer', string> = { return: 'DV', layaway: 'AP', payment: 'PG', transfer: 'PED' };

/** Serie de la modalidad del backend para ventas y devoluciones (p. ej. «X01V» + 6 dígitos). Vacía = series locales. */
export interface FolioSeries { serie: string; width: number }
let modalitySeries: Partial<Record<'sale' | 'return', FolioSeries>> = {};

/** «X01V229283» → serie «X01V», 229283, ancho 6. Null si no termina en dígitos. */
export function parseFolio(folio: string): { serie: string; number: number; width: number } | null {
  const m = /^(.*?)(\d+)$/.exec(folio.trim());
  return m && m[1] ? { serie: m[1], number: Number(m[2]), width: m[2].length } : null;
}

/**
 * Adopta los folios de la modalidad (siguiente a usar) como serie de ventas y devoluciones. Si el POS antiguo avanzó, el contador local
 * se adelanta; nunca retrocede. Sin folios válidos se conservan las series locales. Quien llama garantiza que la caja es de esta sesión.
 */
export async function seedModalityFolios(companyId: string, branch: BranchKey, folios: { sale?: string; return?: string; pending?: string }): Promise<void> {
  const next: typeof modalitySeries = {};
  const rows: Array<{ key: string; number: number }> = [];
  for (const type of ['sale', 'return'] as const) {
    const p = parseFolio(folios[type] ?? '');
    if (!p) continue;
    next[type] = { serie: p.serie, width: p.width };
    rows.push({ key: counterKey(companyId, branch, type, p.serie), number: p.number });
  }
  // Consecutivo de ventas pendientes: solo numérico (sin serie), 10 dígitos al formatear.
  const pending = /^\d+$/.test((folios.pending ?? '').trim()) ? Number(folios.pending!.trim()) : null;
  if (pending !== null) rows.push({ key: counterKey(companyId, branch, 'pending'), number: pending });
  await db.transaction('rw', db.folios, async () => {
    for (const r of rows) {
      const cur = await db.folios.get(r.key);
      if (!cur || cur.next < r.number) await db.folios.put({ key: r.key, next: r.number });
    }
  });
  modalitySeries = next;
}

export const clearModalityFolios = () => { modalitySeries = {}; };

function counterKey(companyId: string, branch: BranchKey, type: FolioType, serie?: string): string {
  const scope = COMPANY_WIDE.includes(type) ? 'all' : branch;
  return `${companyId}:${scope}:${type}${serie ? `:${serie}` : ''}`;
}

async function format(companyId: string, branch: BranchKey, type: FolioType, consume: boolean): Promise<string> {
  const company = await db.companies.get(companyId);
  if (!company) throw new Error(`Empresa desconocida: ${companyId}`);
  // Devoluciones, apartados y pagos se numeran por empresa: sus ids son únicos por [empresa+id].
  const scope = COMPANY_WIDE.includes(type) ? 'all' : branch;
  const ms = type === 'sale' || type === 'return' ? modalitySeries[type] : undefined;
  const key = counterKey(companyId, branch, type, ms?.serie);
  const row = (await db.folios.get(key)) ?? { key, next: 1 };
  if (consume) await db.folios.put({ key, next: row.next + 1 });
  if (type === 'pending' || type === 'order' || type === 'reception' || type === 'cut') return String(row.next).padStart(PENDING_WIDTH, '0'); // consecutivo numérico de 10 dígitos, sin serie
  if (ms) return `${ms.serie}${String(row.next).padStart(ms.width, '0')}`; // folio del sistema actual: serie + número, sin guion
  // Cada sucursal tiene su propia serie para que sus ids no choquen en [empresa+id] (series pre-particionadas, AGENTS.md §5.2).
  const branchTag = scope === 'alterno' ? '2' : '';
  const serie = (type === 'sale' ? company.serie : type === 'invoice' ? company.invoiceSerie : SERIES[type]) + branchTag;
  const pad = type === 'sale' || type === 'invoice' ? 6 : 4;
  return `${serie}-${String(row.next).padStart(pad, '0')}`;
}

/** Simula la asignación de folios del sistema actual (AGENTS.md §5.2). */
export const folioRepo: FolioRepository = {
  next: (companyId, branch, type) =>
    db.transaction('rw', db.folios, db.companies, () => format(companyId, branch, type, true)),
  peek: (companyId, branch, type) => format(companyId, branch, type, false)
};
