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
  folio: folioRepo
};

export type Repos = typeof repos;
