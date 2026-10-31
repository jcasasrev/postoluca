import type { Product } from '../domain/types';
import type { Transfer } from '../domain/transfers';
import type { InvoiceStatus } from '../domain/invoicing';
import type { Tender } from '../domain/payment';
import type { Promotion } from '../domain/types';

export type BranchKey = 'principal' | 'alterno';
export type Warehouse = BranchKey | 'transit';
export type PayMethod = 'cash' | 'card' | 'transfer' | 'mixed' | 'credit';

export interface Branch { key: BranchKey; companyId: string; name: string; register: string; cashier: string }

export interface Company {
  id: string; short: string; legal: string; rfc: string; serie: string; invoiceSerie: string;
  csd: string; promoText: string; branches: Branch[];
}

export interface ProductRecord extends Product {
  nameNorm: string;
  stock: Record<Warehouse, number>;
  min: number;
  icon: string;
}

export interface Customer {
  id: string; companyId: string; name: string; rfc: string; phone?: string;
  creditLimit: number | null; terms: string; balance: number; blocked?: boolean; overdue?: boolean;
}

export interface SaleLine { productId: string; name: string; sku: string; qty: number; price: number; returned: number; discount?: number }

export interface Sale {
  id: string; companyId: string; branch: BranchKey; createdAt: string; customerId: string;
  customerName: string; rfc: string; total: number; method: PayMethod; methodLabel: string;
  status: InvoiceStatus; shiftNumber: number; lines: SaleLine[];
  creditPaid?: number; creditBalance?: number; creditDue?: string;
  payments?: Tender[]; change?: number; discount?: number; promotions?: string[];
}

export interface Shift {
  key: string; companyId: string; branch: BranchKey; open: boolean; number: number; openedAt: string;
  tickets: number; salesTotal: number; cashSales: number; cardSales: number; transferSales: number;
  creditSales: number; cashRefunds: number; opening: number; withdrawals: number; deposits?: number; counts: number[];
  movements?: ShiftMovement[]; closedAt?: string;
  cut?: { counted: number; expected: number; difference: number; authorizedBy?: string };
}

export interface TransferDoc extends Transfer { companyId: string }

export interface Payment {
  id: string; companyId: string; branch: BranchKey; type: 'layaway' | 'credit'; targetId: string;
  customerName: string; amount: number; method: PayMethod; methodLabel: string;
  balanceBefore: number; balanceAfter: number; shiftNumber: number; note: string; createdAt: string;
  uuid?: string;
}

export interface ReturnDoc {
  id: string; companyId: string; branch: BranchKey; saleId: string; createdAt: string;
  lines: Array<{ productId: string; qty: number }>; reason: string; resolution: 'refund' | 'exchange';
  refundMethod: PayMethod; total: number; creditNoteRequired: boolean; authorizedBy: string;
  exchange?: Array<{ productId: string; qty: number }>;
  settlement?: { kind: 'refund' | 'collect' | 'even'; amount: number }; restock?: boolean; creditApplied?: number;
}

export interface Layaway {
  id: string; companyId: string; branch: BranchKey; customerId: string; customerName: string;
  total: number; deposit: number; balance: number; method: PayMethod; methodLabel: string;
  dueDate: string; createdAt: string; status: 'Activo' | 'Liquidado' | 'Cancelado';
  lines: Array<{ productId: string; name: string; sku: string; qty: number; price: number }>;
}

export interface PendingSale {
  id: string; companyId: string; branch: BranchKey; createdAt: string; customerId: string;
  lines: Array<{ productId: string; qty: number; unitPrice: number }>;
}

export interface InvoiceDoc {
  id: string; companyId: string; branch: BranchKey; kind: 'individual' | 'global' | 'credit_note';
  saleIds: string[]; uuid: string; total: number; createdAt: string; rfc: string; cancelled?: boolean;
  relatedTo?: string; cfdiUse?: string; email?: string; name?: string; day?: string;
}

export interface SeedData {
  company: Company;
  products: ProductRecord[];
  customers: Customer[];
  sales: Sale[];
  shifts: Shift[];
  transfers: TransferDoc[];
  payments: Payment[];
  layaways: Layaway[];
  folios: Array<{ key: string; next: number }>;
}

export interface ShiftMovement {
  id: string; kind: 'in' | 'out'; amount: number; reason: string; authorizedBy: string; at: string;
}

export interface PromotionRecord extends Promotion { companyId: string }
