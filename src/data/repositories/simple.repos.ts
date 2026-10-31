import type { Table } from 'dexie';
import { db } from '../db';
import type {
  BranchKey, Customer, InvoiceDoc, Layaway, Payment, PendingSale, ReturnDoc, Sale, Shift, TransferDoc
} from '../types';

type Key = [string, string];

/** Repositorio genérico por empresa; cada agregado lo especializa con consultas por sucursal. */
function byCompany<T extends { id: string; companyId: string }>(table: Table<T, Key>) {
  return {
    list: (companyId: string) => table.where('companyId').equals(companyId).toArray(),
    byId: (companyId: string, id: string) => table.get([companyId, id]),
    save: async (row: T) => {
      await table.put(row);
    },
    remove: (companyId: string, id: string) => table.delete([companyId, id])
  };
}

function byBranch<T extends { id: string; companyId: string; branch: BranchKey }>(table: Table<T, Key>) {
  return {
    ...byCompany(table),
    listByBranch: (companyId: string, branch: BranchKey) =>
      table.where('[companyId+branch]').equals([companyId, branch]).toArray()
  };
}

export const customerRepo = byCompany<Customer>(db.customers);
export const transferRepo = byCompany<TransferDoc>(db.transfers);
export const saleRepo = byBranch<Sale>(db.sales);
export const paymentRepo = byBranch<Payment>(db.payments);
export const returnRepo = byBranch<ReturnDoc>(db.returns);
export const layawayRepo = byBranch<Layaway>(db.layaways);
export const pendingSaleRepo = byBranch<PendingSale>(db.pendingSales);
export const invoiceRepo = byBranch<InvoiceDoc>(db.invoices);

export const shiftRepo = {
  get: (companyId: string, branch: BranchKey) => db.shifts.get(`${companyId}:${branch}`),
  save: async (shift: Shift) => {
    await db.shifts.put(shift);
  }
};

export const companyRepo = {
  list: () => db.companies.toArray(),
  byId: (id: string) => db.companies.get(id)
};
