import type { Sale, SaleLine, SeedData } from '../types';
import { customers, dateIn, daysAgo, emptyCounts, products, todayAt } from './helpers';

const C = 'rlr';
const line = (productId: string, name: string, sku: string, qty: number, price: number): SaleLine => ({
  productId, name, sku, qty, price, returned: 0
});

type Who = [id: string, name: string, rfc: string];
const PUB: Who = ['public', 'Público en general', ''];
const RAY: Who = ['c1', 'Taller El Rayo', 'TER210405LM8'];
const SUR: Who = ['c2', 'Moto Refacciones Sur', 'MRS160722PK4'];

const sale = (
  id: string, time: string, who: Who, total: number, method: Sale['method'], label: string,
  status: Sale['status'], lines: SaleLine[], extra: Partial<Sale> = {}
): Sale => ({
  id, companyId: C, branch: 'principal', createdAt: todayAt(time), customerId: who[0], customerName: who[1],
  rfc: who[2], total, method, methodLabel: label, status, shiftNumber: 4, lines, ...extra
});

export const rlrSeed: SeedData = {
  company: {
    id: C, short: 'Refacciones La Rueda', legal: 'Refacciones La Rueda, S. de R.L. de C.V.', rfc: 'RLR120918AB4',
    serie: 'B', invoiceSerie: 'B', csd: 'Vence 04 ago 2027', promoText: 'Balatas de disco al 15% hasta el 31 oct',
    branches: [
      { key: 'principal', companyId: C, name: 'Sucursal Norte', register: 'Caja 01', cashier: 'Ana Martínez' },
      { key: 'alterno', companyId: C, name: 'Sucursal Centro', register: 'Caja 02', cashier: 'Carlos Méndez' }
    ]
  },
  products: products(C, [
    ['r1', 'CAD-428H', 'Cadena 428H 120L', 'Refacciones', 18900, 46, 20, 0, 12, 'p-chain'],
    ['r2', 'BAL-DIS', 'Balatas de disco orgánicas', 'Frenos', 24900, 34, 15, 0, 10, 'p-disc'],
    ['r3', 'CAM-26', 'Cámara 26 × 1.95', 'Llantas y cámaras', 9900, 52, 30, 0, 15, 'p-tube'],
    ['r4', 'ACE-120', 'Aceite para cadena 120 ml', 'Mantenimiento', 8900, 28, 9, 0, 8, 'p-tool'],
    ['r5', 'SRV-RUE', 'Servicio de rueda', 'Servicios', 35000, 0, 0, 0, 0, 'p-wrench', true],
    ['r6', 'CAS-VIA', 'Casco urbano Vía', 'Cascos y protección', 89000, 7, 3, 0, 4, 'p-helmet'],
    ['r7', 'LLA-20', 'Llanta 20 × 2.125', 'Llantas y cámaras', 39900, 9, 5, 0, 6, 'p-tire'],
    ['r8', 'KIT-LED', 'Kit de luces LED', 'Iluminación', 42000, 5, 2, 0, 4, 'p-light']
  ]),
  customers: customers(C, [
    ['public', 'Público en general', '', undefined, null, 'Sin RFC'],
    ['c1', 'Taller El Rayo', 'TER210405LM8', '81 2033 4470', 1800000, 'Crédito 30 días'],
    ['c2', 'Moto Refacciones Sur', 'MRS160722PK4', '81 4470 1182', 861000, 'Crédito 15 días', 89000]
  ]),
  sales: [
    sale('B-000411', '12:22', SUR, 84800, 'cash', 'Efectivo', 'Pendiente', [
      line('r2', 'Balatas de disco orgánicas', 'BAL-DIS', 2, 24900),
      line('r5', 'Servicio de rueda', 'SRV-RUE', 1, 35000)
    ]),
    sale('B-000410', '11:54', PUB, 37700, 'card', 'Tarjeta', 'Global', [
      line('r1', 'Cadena 428H 120L', 'CAD-428H', 1, 18900),
      line('r3', 'Cámara 26 × 1.95', 'CAM-26', 1, 9900),
      line('r4', 'Aceite para cadena 120 ml', 'ACE-120', 1, 8900)
    ]),
    sale('B-000409', '11:20', RAY, 113900, 'transfer', 'Transferencia', 'Facturado', [
      line('r6', 'Casco urbano Vía', 'CAS-VIA', 1, 89000),
      line('r2', 'Balatas de disco orgánicas', 'BAL-DIS', 1, 24900)
    ]),
    sale('B-000408', '10:43', PUB, 22900, 'cash', 'Efectivo', 'Global', [line('', 'Venta de mostrador', 'MOSTRADOR', 1, 22900)]),
    sale('B-000407', '09:58', PUB, 42000, 'cash', 'Efectivo', 'Cancelado', [line('r8', 'Kit de luces LED', 'KIT-LED', 1, 42000)]),
    sale('B-000406', '09:35', SUR, 89000, 'credit', 'Crédito 15 días', 'Pendiente',
      [line('r6', 'Casco urbano Vía', 'CAS-VIA', 1, 89000)],
      { creditPaid: 0, creditBalance: 89000, creditDue: dateIn(4) })
  ],
  shifts: [
    {
      key: `${C}:principal`, companyId: C, branch: 'principal', open: true, number: 4, openedAt: '09:10', tickets: 11,
      salesTotal: 482000, cashSales: 236000, cardSales: 168000, transferSales: 78000, creditSales: 0,
      cashRefunds: 0, opening: 150000, withdrawals: 0, counts: [3, 1, 1, 1, 1, 0, 100, 0, 0, 0, 0]
    },
    {
      key: `${C}:alterno`, companyId: C, branch: 'alterno', open: true, number: 2, openedAt: '08:45', tickets: 4,
      salesTotal: 163880, cashSales: 89680, cardSales: 50400, transferSales: 19500, creditSales: 0,
      cashRefunds: 0, opening: 100000, withdrawals: 0, counts: emptyCounts()
    }
  ],
  transfers: [
    {
      id: 'PED-0115', companyId: C, requester: 'alterno', supplier: 'principal', createdAt: daysAgo(0, 3),
      requestedBy: 'Carlos Méndez', note: 'Pedido para exhibición de cadenas y lubricantes.',
      lines: [{ productId: 'r1', requested: 8, shipped: 0 }, { productId: 'r4', requested: 6, shipped: 0 }],
      transferGuide: null, receptionGuides: []
    },
    {
      id: 'PED-0114', companyId: C, requester: 'alterno', supplier: 'principal', createdAt: daysAgo(12),
      requestedBy: 'Carlos Méndez', note: 'Surtido de balatas y cámaras para la sucursal Centro.',
      lines: [{ productId: 'r2', requested: 6, shipped: 6 }, { productId: 'r3', requested: 6, shipped: 6 }],
      transferGuide: { id: 'GT-0114', createdAt: daysAgo(12), shippedBy: 'Ana Martínez', note: 'Guía completa.' },
      receptionGuides: [{
        id: 'GR-0114-01', createdAt: daysAgo(11), receivedBy: 'Carlos Méndez', note: 'Recepción completa sin diferencias.',
        lines: [{ productId: 'r2', qty: 6 }, { productId: 'r3', qty: 6 }]
      }]
    }
  ],
  payments: [],
  layaways: [{
    id: 'AP-0001', companyId: C, branch: 'principal', customerId: 'c1', customerName: 'Taller El Rayo',
    total: 128900, deposit: 25780, balance: 103120, method: 'cash', methodLabel: 'Efectivo', dueDate: dateIn(9),
    createdAt: daysAgo(6), status: 'Activo',
    lines: [
      { productId: 'r6', name: 'Casco urbano Vía', sku: 'CAS-VIA', qty: 1, price: 89000 },
      { productId: 'r7', name: 'Llanta 20 × 2.125', sku: 'LLA-20', qty: 1, price: 39900 }
    ]
  }],
  folios: [
    { key: `${C}:principal:sale`, next: 412 }, { key: `${C}:alterno:sale`, next: 120 },
    { key: `${C}:principal:invoice`, next: 118 }, { key: `${C}:alterno:invoice`, next: 118 },
    { key: `${C}:all:transfer`, next: 116 }, { key: `${C}:all:layaway`, next: 2 }, { key: `${C}:all:payment`, next: 1 }
  ]
};
