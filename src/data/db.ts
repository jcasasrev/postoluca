import Dexie, { type Table } from 'dexie';
import type { IcOp } from '../domain/intercompany';
import type {
  Company, Customer, GuiaRecepcion, InvoiceDoc, Layaway, Payment, PendingSale, ProductRecord, PromotionRecord, Receivable, ReturnDoc, Sale, Shift, TransferDoc
} from './types';

export interface OutboxRow {
  id: string;
  idempotencyKey: string;
  type: 'sale' | 'return' | 'payment' | 'cash' | 'invoice' | 'transfer' | 'shift' | 'inventory' | 'intercompany' | 'reception';
  companyId: string;
  payload: unknown;
  status: 'pending' | 'rejected' | 'done' | 'cancelled';
  createdAt: string;
  rejection?: { code: string; message: string; action: string };
  /** Envío al servidor: intentos, último intento/error, próximo intento permitido y referencia devuelta por el servidor. */
  attempts?: number; lastAttemptAt?: string; lastError?: string; nextAttemptAt?: string; serverRef?: string;
}

type Key = [string, string];

/** Familia/categoría de productos traída del backend (caché por empresa). */
export interface CategoryRecord { companyId: string; code: string; name: string }

export interface AuditRow {
  id: string; companyId: string; at: string; user: string; action: string; entity: string;
  before: unknown; after: unknown; reason: string; authorizedBy: string;
}

export class PosDb extends Dexie {
  companies!: Table<Company, string>;
  products!: Table<ProductRecord, Key>;
  customers!: Table<Customer, Key>;
  sales!: Table<Sale, Key>;
  shifts!: Table<Shift, string>;
  transfers!: Table<TransferDoc, Key>;
  payments!: Table<Payment, Key>;
  returns!: Table<ReturnDoc, Key>;
  layaways!: Table<Layaway, Key>;
  pendingSales!: Table<PendingSale, Key>;
  invoices!: Table<InvoiceDoc, Key>;
  folios!: Table<{ key: string; next: number }, string>;
  outbox!: Table<OutboxRow, string>;
  audit!: Table<AuditRow, string>;
  intercompany!: Table<IcOp, string>;
  promotions!: Table<PromotionRecord, string>;
  categories!: Table<CategoryRecord, Key>;
  receivables!: Table<Receivable, Key>;
  guiaRecepciones!: Table<GuiaRecepcion, [string, number]>;

  constructor(name = 'rodada-pos') {
    super(name);
    this.version(1).stores({
      companies: 'id',
      products: '[companyId+id], companyId, [companyId+sku]',
      customers: '[companyId+id], companyId',
      sales: '[companyId+id], companyId, [companyId+branch]',
      shifts: 'key, companyId',
      transfers: '[companyId+id], companyId',
      payments: '[companyId+id], companyId, [companyId+branch]',
      returns: '[companyId+id], companyId, [companyId+branch]',
      layaways: '[companyId+id], companyId, [companyId+branch]',
      pendingSales: '[companyId+id], companyId, [companyId+branch]',
      invoices: '[companyId+id], companyId, [companyId+branch]',
      folios: 'key',
      outbox: 'id, idempotencyKey, status'
    });
    this.version(2).stores({ audit: 'id, companyId' });
    this.version(3).stores({ intercompany: 'id' });
    this.version(4).stores({ promotions: 'id, companyId' });
    this.version(5).stores({ categories: '[companyId+code], companyId' });
    this.version(6).stores({ receivables: '[companyId+id], companyId' });
    this.version(7).stores({ guiaRecepciones: '[companyId+idmaeedo], companyId' });
  }
}

export const db = new PosDb();
