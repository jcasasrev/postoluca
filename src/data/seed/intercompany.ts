import type { IcLine, IcOp } from '../../domain/intercompany';
import { daysAgo } from './helpers';

const line = (productId: string, sku: string, name: string, qty: number, unitPrice: number, shipped: number, received: number): IcLine =>
  ({ productId, sku, name, qty, unitPrice, shipped, received });

export const IC_SEED: IcOp[] = [
  {
    id: 'IC-0008', sellerId: 'bdc', buyerId: 'rlr', status: 'en_transito', createdAt: daysAgo(0, 3), payment: 'Crédito 30 días',
    authorizedBy: 'Ana Martínez', cfdi: { uuid: '9F4C-2A81-77D0', cartaPorte: true, issuedAt: daysAgo(0, 3) },
    lines: [
      line('b2', 'CAD-SH10', 'Cadena Shimano HG54 10v', 40, 68900, 40, 0), line('b4', 'CAS-GIR', 'Casco Giro Register MIPS', 20, 189000, 20, 0),
      line('b1', 'CAM-29P', 'Cámara 29" Presta', 50, 14900, 50, 0), line('b7', 'LUZ-FLR', 'Luz trasera Flare R', 10, 112000, 10, 0)
    ]
  },
  {
    id: 'IC-0007', sellerId: 'rlr', buyerId: 'bdc', status: 'recibida', createdAt: daysAgo(6), payment: 'Contado', authorizedBy: 'Ana Martínez',
    cfdi: { uuid: 'B15E-4C20-0A93', cartaPorte: true, issuedAt: daysAgo(6) },
    lines: [line('r6', 'CAS-VIA', 'Casco urbano Vía', 30, 89000, 30, 30), line('r3', 'CAM-26', 'Cámara 26 × 1.95', 55, 9900, 55, 55)]
  },
  {
    id: 'IC-0006', sellerId: 'bdc', buyerId: 'rlr', status: 'autorizada', createdAt: daysAgo(3), payment: 'Crédito 30 días', authorizedBy: 'Ana Martínez',
    lines: [line('b2', 'CAD-SH10', 'Cadena Shimano HG54 10v', 20, 68900, 0, 0), line('b1', 'CAM-29P', 'Cámara 29" Presta', 33, 14900, 0, 0)]
  },
  {
    id: 'IC-0005', sellerId: 'rlr', buyerId: 'bdc', status: 'borrador', createdAt: daysAgo(9), payment: 'Por definir',
    lines: [line('r6', 'CAS-VIA', 'Casco urbano Vía', 60, 89000, 0, 0), line('r1', 'CAD-428H', 'Cadena 428H 120L', 16, 18900, 0, 0)]
  }
];

export const IC_FOLIO = { key: 'group:ic', next: 9 };
