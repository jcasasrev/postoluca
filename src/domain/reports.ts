import { splitIva } from './money';

export interface ReportSale {
  id: string;
  companyId: string;
  branch: string;
  createdAt: string;
  total: number;
  method: 'cash' | 'card' | 'transfer' | 'mixed' | 'credit';
  status: string;
  payments?: Array<{ method: 'cash' | 'card' | 'transfer'; amount: number }>;
  lines: Array<{ productId: string; name: string; qty: number; price: number }>;
}

/** Día local (YYYY-MM-DD) de una marca de tiempo ISO. */
export const dayKey = (iso: string): string => new Date(iso).toLocaleDateString('sv-SE');

export function filterSales<T extends ReportSale>(sales: T[], f: { companyId: string; branch: string; day: string }): T[] {
  return sales.filter((s) => s.companyId === f.companyId && s.branch === f.branch && dayKey(s.createdAt) === f.day);
}

const active = <T extends ReportSale>(sales: T[]) => sales.filter((s) => s.status !== 'Cancelado');

export function summarize(sales: ReportSale[]) {
  const ok = active(sales);
  const total = ok.reduce((s, x) => s + x.total, 0);
  const tickets = ok.length;
  return {
    total, tickets, average: tickets ? Math.round(total / tickets) : 0, iva: splitIva(total).iva,
    cancelled: sales.length - ok.length
  };
}

export function salesByPayment(sales: ReportSale[]): { cash: number; card: number; transfer: number; credit: number } {
  const out = { cash: 0, card: 0, transfer: 0, credit: 0 };
  for (const s of active(sales)) {
    if (s.method === 'mixed' && s.payments?.length) {
      for (const p of s.payments) out[p.method] += p.amount;
    } else if (s.method === 'mixed') {
      out.cash += s.total;
    } else {
      out[s.method] += s.total;
    }
  }
  return out;
}

export function topProducts(sales: ReportSale[], n: number): Array<{ name: string; units: number; revenue: number }> {
  const map = new Map<string, { name: string; units: number; revenue: number }>();
  for (const s of active(sales)) {
    for (const l of s.lines) {
      if (!l.productId) continue;
      const row = map.get(l.productId) ?? { name: l.name, units: 0, revenue: 0 };
      row.units += l.qty;
      row.revenue += l.qty * l.price;
      map.set(l.productId, row);
    }
  }
  return [...map.values()].sort((a, b) => b.revenue - a.revenue || b.units - a.units).slice(0, n);
}

/** 13 días de historial más hoy. */
export function dailySeries(today: number, history: number[]): number[] {
  return [...history.slice(-13), today];
}

const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export const exportCsv = (rows: string[][]): string => rows.map((r) => r.map(cell).join(',')).join('\n');
