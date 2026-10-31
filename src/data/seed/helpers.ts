import type { Customer, ProductRecord } from '../types';

export function norm(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

export const daysAgo = (n: number, hours = 0): string =>
  new Date(Date.now() - n * 86400000 - hours * 3600000).toISOString();
export const dateIn = (n: number): string => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
export const todayAt = (hhmm: string): string => {
  const d = new Date();
  const [h, m] = hhmm.split(':').map(Number);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};

type RawProduct = [
  id: string, sku: string, name: string, family: string, price: number,
  stock: number, stockAlt: number, transit: number, min: number, icon: string, service?: boolean
];

export function products(companyId: string, rows: RawProduct[]): ProductRecord[] {
  return rows.map(([id, sku, name, family, price, stock, stockAlt, transit, min, icon, service]) => ({
    id, companyId, sku, techCode: sku.replace('-', ''), name, family, price, service,
    nameNorm: norm(`${name} ${sku}`),
    stock: { principal: stock, alterno: stockAlt, transit },
    min, icon
  }));
}

type RawCustomer = [
  id: string, name: string, rfc: string, phone: string | undefined,
  credit: number | null, terms: string, balance?: number
];

export function customers(companyId: string, rows: RawCustomer[]): Customer[] {
  return rows.map(([id, name, rfc, phone, creditLimit, terms, balance]) => ({
    id, companyId, name, rfc, phone, creditLimit, terms, balance: balance ?? 0
  }));
}

export const emptyCounts = (): number[] => new Array(11).fill(0);
