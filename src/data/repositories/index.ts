import type { IcOp } from '../../domain/intercompany';
import { db } from '../db';
import { folioRepo } from './folio.repo';
import { productRepo } from './product.repo';
import {
  companyRepo, customerRepo, invoiceRepo, layawayRepo, paymentRepo, pendingSaleRepo, returnRepo, saleRepo,
  shiftRepo, transferRepo
} from './simple.repos';

/** Frontera de datos: hoy Dexie; mañana Axios → BFF con las mismas firmas. */
export const repos = {
  company: companyRepo,
  product: productRepo,
  customer: customerRepo,
  sale: saleRepo,
  shift: shiftRepo,
  transfer: transferRepo,
  payment: paymentRepo,
  return: returnRepo,
  layaway: layawayRepo,
  pendingSale: pendingSaleRepo,
  invoice: invoiceRepo,
  folio: folioRepo,
  promotion: {
    list: (companyId: string) => db.promotions.where('companyId').equals(companyId).toArray()
  },
  intercompany: {
    list: () => db.intercompany.toArray(),
    byId: (id: string) => db.intercompany.get(id),
    save: async (op: IcOp) => { await db.intercompany.put(op); }
  }
};

export type Repos = typeof repos;
