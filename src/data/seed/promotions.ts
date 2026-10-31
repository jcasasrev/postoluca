import type { PromotionRecord } from '../types';
import { dateIn } from './helpers';

/** Promociones por empresa (AGENTS.md §12): vigencia, prioridad y no acumulables. */
export const PROMOTIONS: PromotionRecord[] = [
  {
    id: 'bdc-p1', companyId: 'bdc', title: 'Multiherramienta Topeak al 20%', kind: 'percent', percent: 20, productIds: ['b12'],
    priority: 1, stackable: false, validFrom: dateIn(-10), validTo: dateIn(20)
  },
  {
    id: 'rlr-p1', companyId: 'rlr', title: 'Balatas de disco al 15%', kind: 'percent', percent: 15, productIds: ['r2'],
    priority: 1, stackable: false, validFrom: dateIn(-10), validTo: dateIn(20)
  }
];
