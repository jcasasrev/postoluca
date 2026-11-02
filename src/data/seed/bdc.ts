import type { Sale, SaleLine, SeedData } from '../types';
import { customers, dateIn, daysAgo, emptyCounts, products, todayAt } from './helpers';


const C = 'bdc';
const line = (productId: string, name: string, sku: string, qty: number, price: number): SaleLine => ({
  productId, name, sku, qty, price, returned: 0
});
const misc = (total: number) => [line('', 'Venta de mostrador', 'MOSTRADOR', 1, total)];

type Who = [id: string, name: string, rfc: string];
const PUB: Who = ['public', 'Público en general', ''];
const CAD: Who = ['c2', 'Taller La Cadena', 'TLC180203AB1'];
const MAR: Who = ['c1', 'María Fernanda Ruiz', 'RUFM900512Q3'];
const DIS: Who = ['c3', 'Distribuidora Pedal', 'DPE150611K2'];
const JUA: Who = ['c4', 'Juan Pérez', 'PEPJ900101AB1'];

const sale = (
  id: string, time: string, who: Who, total: number, method: Sale['method'], label: string,
  status: Sale['status'], lines: SaleLine[], extra: Partial<Sale> = {}
): Sale => ({
  id, companyId: C, branch: 'principal', createdAt: todayAt(time), customerId: who[0], customerName: who[1],
  rfc: who[2], total, method, methodLabel: label, status, shiftNumber: 12, lines, ...extra
});

export const bdcSeed: SeedData = {
  company: {
    id: C, short: 'Bicicletas del Centro', legal: 'Bicicletas del Centro, S.A. de C.V.', rfc: 'BDC850214KJ3',
    serie: 'T', invoiceSerie: 'A', csd: 'Vence 12 mar 2027', promoText: '2.ª cámara al 50% hasta el 31 oct',
    branches: [
      { key: 'principal', companyId: C, name: 'Sucursal Centro', register: 'Caja 03', cashier: 'Ana Martínez' },
      { key: 'alterno', companyId: C, name: 'Sucursal Norte', register: 'Caja 01', cashier: 'Carlos Méndez' }
    ]
  },
  products: products(C, [
    ['b1', 'CAM-29P', 'Cámara 29" Presta', 'Llantas y cámaras', 14900, 38, 22, 2, 12, 'p-tube'],
    ['b2', 'CAD-SH10', 'Cadena Shimano HG54 10v', 'Refacciones', 68900, 14, 8, 0, 6, 'p-chain'],
    ['b3', 'SRV-AJU', 'Servicio de ajuste general', 'Servicios', 45000, 0, 0, 0, 0, 'p-wrench', true],
    ['b4', 'CAS-GIR', 'Casco Giro Register MIPS', 'Cascos y protección', 189000, 9, 5, 0, 4, 'p-helmet'],
    ['b5', 'LLA-CO28', 'Llanta Continental 700 × 28', 'Llantas y cámaras', 124900, 6, 3, 0, 8, 'p-tire'],
    ['b6', 'PUN-ERG', 'Puños Ergon GP1', 'Refacciones', 94500, 11, 6, 1, 4, 'p-grip'],
    ['b7', 'LUZ-FLR', 'Luz trasera Flare R', 'Iluminación', 112000, 4, 2, 0, 6, 'p-light'],
    ['b8', 'FRE-MT2', 'Frenos hidráulicos MT200', 'Refacciones', 278000, 3, 1, 0, 4, 'p-disc'],
    ['b9', 'BIC-GTA', 'Bicicleta GT Avalanche 29', 'Bicicletas', 1699000, 2, 1, 0, 1, 'p-bike'],
    ['b10', 'GUA-GIB', 'Guantes Giro Bravo', 'Cascos y protección', 69000, 16, 10, 0, 6, 'p-glove'],
    ['b11', 'PED-M52', 'Pedales Shimano PD-M520', 'Refacciones', 54000, 12, 7, 0, 4, 'p-pedal'],
    ['b12', 'HER-TOP', 'Multiherramienta Topeak', 'Accesorios', 82000, 8, 4, 0, 3, 'p-tool']
  ]),
  customers: customers(C, [
    ['public', 'Público en general', '', undefined, null, 'Sin RFC'],
    ['c1', 'María Fernanda Ruiz', 'RUFM900512Q3', '55 1842 9021', 1240000, 'Crédito 30 días'],
    ['c2', 'Taller La Cadena', 'TLC180203AB1', '55 9034 1188', 2661000, 'Crédito 30 días', 139000],
    ['c3', 'Distribuidora Pedal', 'DPE150611K2', '55 4471 2205', 0, 'Solo apartados'],
    ['c4', 'Juan Pérez', 'PEPJ900101AB1', '55 1842 7700', 500000, 'Crédito 30 días', 100000]
  ]),
  sales: [
    sale('T-001283', '12:36', CAD, 294800, 'card', 'Tarjeta', 'Facturado', [
      line('b2', 'Cadena Shimano HG54 10v', 'CAD-SH10', 2, 68900),
      line('b7', 'Luz trasera Flare R', 'LUZ-FLR', 1, 112000),
      line('b3', 'Servicio de ajuste general', 'SRV-AJU', 1, 45000)
    ]),
    sale('T-001282', '12:12', PUB, 68900, 'cash', 'Efectivo', 'Global', [line('b2', 'Cadena Shimano HG54 10v', 'CAD-SH10', 1, 68900)]),
    sale('T-001281', '11:58', MAR, 154700, 'cash', 'Efectivo', 'Pendiente', [
      line('b1', 'Cámara 29" Presta', 'CAM-29P', 2, 14900),
      line('b5', 'Llanta Continental 700 × 28', 'LLA-CO28', 1, 124900)
    ]),
    sale('T-001280', '11:42', PUB, 43000, 'cash', 'Efectivo', 'Global', misc(43000)),
    sale('T-001279', '11:15', DIS, 894000, 'transfer', 'Transferencia', 'Pendiente', [
      line('b4', 'Casco Giro Register MIPS', 'CAS-GIR', 4, 189000),
      line('b10', 'Guantes Giro Bravo', 'GUA-GIB', 2, 69000)
    ]),
    sale('T-001278', '10:51', PUB, 24900, 'cash', 'Efectivo', 'Global', misc(24900)),
    sale('T-001277', '10:20', PUB, 35000, 'cash', 'Efectivo', 'Cancelado', misc(35000)),
    sale('T-001276', '10:05', CAD, 189000, 'credit', 'Crédito 30 días', 'Pendiente',
      [line('b4', 'Casco Giro Register MIPS', 'CAS-GIR', 1, 189000)],
      { creditPaid: 50000, creditBalance: 139000, creditDue: dateIn(6) }),
    sale('T-001275', '09:52', JUA, 50000, 'credit', 'Crédito 30 días', 'Pendiente',
      [line('b3', 'Servicio de ajuste general', 'SRV-AJU', 1, 50000)],
      { creditPaid: 0, creditBalance: 50000, creditDue: dateIn(3) }),
    sale('T-001274', '09:36', JUA, 30000, 'credit', 'Crédito 30 días', 'Pendiente',
      [line('b3', 'Servicio de ajuste general', 'SRV-AJU', 1, 30000)],
      { creditPaid: 0, creditBalance: 30000, creditDue: dateIn(5) }),
    sale('T-001273', '09:18', JUA, 20000, 'credit', 'Crédito 30 días', 'Pendiente',
      [line('b3', 'Servicio de ajuste general', 'SRV-AJU', 1, 20000)],
      { creditPaid: 0, creditBalance: 20000, creditDue: dateIn(7) })
  ],
  shifts: [
    {
      key: `${C}:principal`, companyId: C, branch: 'principal', open: true, number: 12, openedAt: '08:02', tickets: 23,
      salesTotal: 1137000, cashSales: 693000, cardSales: 324000, transferSales: 120000, creditSales: 0,
      cashRefunds: 0, opening: 150000, withdrawals: 200000, counts: [4, 2, 5, 3, 2, 0, 2, 2, 0, 0, 0]
    },
    {
      key: `${C}:alterno`, companyId: C, branch: 'alterno', open: true, number: 5, openedAt: '08:45', tickets: 7,
      salesTotal: 386580, cashSales: 263340, cardSales: 97200, transferSales: 30000, creditSales: 0,
      cashRefunds: 0, opening: 100000, withdrawals: 0, counts: emptyCounts()
    }
  ],
  transfers: [
    {
      id: 'PED-0043', companyId: C, requester: 'principal', supplier: 'alterno', createdAt: daysAgo(0, 2),
      requestedBy: 'Ana Martínez', note: 'Reposición para la vitrina de accesorios.',
      lines: [{ productId: 'b4', requested: 4, shipped: 0 }, { productId: 'b10', requested: 6, shipped: 0 }],
      transferGuide: null, receptionGuides: []
    },
    {
      id: 'PED-0042', companyId: C, requester: 'alterno', supplier: 'principal', createdAt: daysAgo(2),
      requestedBy: 'Carlos Méndez', note: 'Reposición de cámaras y refacciones para la sucursal Norte.',
      lines: [
        { productId: 'b1', requested: 10, shipped: 10 }, { productId: 'b2', requested: 4, shipped: 4 },
        { productId: 'b6', requested: 3, shipped: 3 }
      ],
      transferGuide: { id: 'GT-0042', createdAt: daysAgo(1, 4), shippedBy: 'Ana Martínez', note: 'Surtido completo. Embarque en una sola caja.' },
      receptionGuides: [{
        id: 'GR-0042-01', createdAt: daysAgo(0, 20), receivedBy: 'Carlos Méndez',
        note: 'Faltan 2 cámaras y 1 par de puños por llegar.',
        lines: [{ productId: 'b1', qty: 8 }, { productId: 'b2', qty: 4 }, { productId: 'b6', qty: 2 }]
      }]
    },
    {
      id: 'PED-0031', companyId: C, requester: 'principal', supplier: 'alterno', createdAt: daysAgo(10),
      requestedBy: 'Ana Martínez', note: 'Surtido de cascos y guantes para la sucursal Centro.',
      lines: [{ productId: 'b4', requested: 4, shipped: 4 }, { productId: 'b10', requested: 8, shipped: 8 }],
      transferGuide: { id: 'GT-0031', createdAt: daysAgo(10), shippedBy: 'Carlos Méndez', note: 'Guía completa.' },
      receptionGuides: [{
        id: 'GR-0031-01', createdAt: daysAgo(9), receivedBy: 'Ana Martínez', note: 'Recepción completa sin diferencias.',
        lines: [{ productId: 'b4', qty: 4 }, { productId: 'b10', qty: 8 }]
      }]
    }
  ],
  payments: [
    {
      id: 'PG-0001', companyId: C, branch: 'principal', type: 'layaway', targetId: 'AP-0001', customerName: 'Taller La Cadena',
      amount: 35400, method: 'cash', methodLabel: 'Efectivo', balanceBefore: 194400, balanceAfter: 159000,
      shiftNumber: 11, note: 'Abono en mostrador', createdAt: daysAgo(1), uuid: 'F3A8-7C21-9D04'
    },
    {
      id: 'PG-0002', companyId: C, branch: 'principal', type: 'credit', targetId: 'T-001276', customerName: 'Taller La Cadena',
      amount: 50000, method: 'transfer', methodLabel: 'Transferencia', balanceBefore: 189000, balanceAfter: 139000,
      shiftNumber: 11, note: '', createdAt: daysAgo(1), uuid: 'C61E-2B87-4A15'
    }
  ],
  layaways: [
    {
      id: 'AP-0001', companyId: C, branch: 'principal', customerId: 'c2', customerName: 'Taller La Cadena',
      total: 243000, deposit: 48600, balance: 159000, method: 'card', methodLabel: 'Tarjeta', dueDate: dateIn(12),
      createdAt: daysAgo(9), status: 'Activo',
      lines: [
        { productId: 'b4', name: 'Casco Giro Register MIPS', sku: 'CAS-GIR', qty: 1, price: 189000 },
        { productId: 'b11', name: 'Pedales Shimano PD-M520', sku: 'PED-M52', qty: 1, price: 54000 }
      ]
    },
    {
      id: 'AP-0002', companyId: C, branch: 'principal', customerId: 'c1', customerName: 'María Fernanda Ruiz',
      total: 193300, deposit: 38660, balance: 154640, method: 'cash', methodLabel: 'Efectivo', dueDate: dateIn(38),
      createdAt: daysAgo(4), status: 'Activo',
      lines: [
        { productId: 'b6', name: 'Puños Ergon GP1', sku: 'PUN-ERG', qty: 1, price: 94500 },
        { productId: 'b10', name: 'Guantes Giro Bravo', sku: 'GUA-GIB', qty: 1, price: 69000 },
        { productId: 'b1', name: 'Cámara 29" Presta', sku: 'CAM-29P', qty: 2, price: 14900 }
      ]
    }
  ],
  folios: [
    { key: `${C}:principal:sale`, next: 1284 }, { key: `${C}:alterno:sale`, next: 801 },
    { key: `${C}:principal:invoice`, next: 482 }, { key: `${C}:alterno:invoice`, next: 482 },
    { key: `${C}:all:transfer`, next: 44 }, { key: `${C}:all:layaway`, next: 3 }, { key: `${C}:all:payment`, next: 3 }
  ]
};
