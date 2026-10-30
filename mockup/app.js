(function () {
  'use strict';

  const byId = (id) => document.getElementById(id);

  const SESSION_KEY = 'rodada.pos.session';
  const USERS = {
    admin: {
      username: 'admin', password: 'admin123', name: 'Ana Martínez',
      initials: 'AM', role: 'Administradora', access: 'Administración', branch: 'principal'
    },
    cajero01: {
      username: 'cajero01', password: '1234', name: 'Carlos Méndez',
      initials: 'CM', role: 'Cajero', access: 'Caja', branch: 'alterno'
    }
  };

  const DENOMS = [
    { value: 100000, label: '$1,000' },
    { value: 50000, label: '$500' },
    { value: 20000, label: '$200' },
    { value: 10000, label: '$100' },
    { value: 5000, label: '$50' },
    { value: 2000, label: '$20' },
    { value: 1000, label: '$10' },
    { value: 500, label: '$5' },
    { value: 200, label: '$2' },
    { value: 100, label: '$1' },
    { value: 50, label: '$0.50' }
  ];

  const COMPANIES = {
    bdc: {
      id: 'bdc',
      short: 'Bicicletas del Centro',
      legal: 'Bicicletas del Centro, S.A. de C.V.',
      rfc: 'BDC850214KJ3',
      branch: 'Sucursal Centro',
      register: 'Caja 03',
      registerAlt: 'Caja 01',
      cashierAlt: 'Carlos Méndez',
      warehouseShort: 'Centro',
      warehouseAltShort: 'Norte',
      cashier: 'Ana Martínez',
      initials: 'AM',
      role: 'Cajera',
      serie: 'T',
      invoiceSerie: 'A',
      invoiceNextFolio: 482,
      globalInvoice: { tickets: 14, amount: 624000 },
      globalTicketCount: 14,
      csd: 'Vence 12 mar 2027',
      promo: { title: 'Promo vigente', text: '2.ª cámara al 50% hasta el 31 oct' },
      products: [
        { id: 'b1', sku: 'CAM-29P', name: 'Cámara 29" Presta', family: 'Llantas y cámaras', price: 14900, stock: 38, stockAlt: 22, transit: 2, min: 12, icon: 'p-tube' },
        { id: 'b2', sku: 'CAD-SH10', name: 'Cadena Shimano HG54 10v', family: 'Refacciones', price: 68900, stock: 14, stockAlt: 8, transit: 0, min: 6, icon: 'p-chain' },
        { id: 'b3', sku: 'SRV-AJU', name: 'Servicio de ajuste general', family: 'Servicios', price: 45000, stock: 0, stockAlt: 0, transit: 0, min: 0, icon: 'p-wrench', service: true },
        { id: 'b4', sku: 'CAS-GIR', name: 'Casco Giro Register MIPS', family: 'Cascos y protección', price: 189000, stock: 9, stockAlt: 5, transit: 0, min: 4, icon: 'p-helmet' },
        { id: 'b5', sku: 'LLA-CO28', name: 'Llanta Continental 700 × 28', family: 'Llantas y cámaras', price: 124900, stock: 6, stockAlt: 3, transit: 0, min: 8, icon: 'p-tire' },
        { id: 'b6', sku: 'PUN-ERG', name: 'Puños Ergon GP1', family: 'Refacciones', price: 94500, stock: 11, stockAlt: 6, transit: 1, min: 4, icon: 'p-grip' },
        { id: 'b7', sku: 'LUZ-FLR', name: 'Luz trasera Flare R', family: 'Iluminación', price: 112000, stock: 4, stockAlt: 2, transit: 0, min: 6, icon: 'p-light' },
        { id: 'b8', sku: 'FRE-MT2', name: 'Frenos hidráulicos MT200', family: 'Refacciones', price: 278000, stock: 3, stockAlt: 1, transit: 0, min: 4, icon: 'p-disc' },
        { id: 'b9', sku: 'BIC-GTA', name: 'Bicicleta GT Avalanche 29', family: 'Bicicletas', price: 1699000, stock: 2, stockAlt: 1, transit: 0, min: 1, icon: 'p-bike' },
        { id: 'b10', sku: 'GUA-GIB', name: 'Guantes Giro Bravo', family: 'Cascos y protección', price: 69000, stock: 16, stockAlt: 10, transit: 0, min: 6, icon: 'p-glove' },
        { id: 'b11', sku: 'PED-M52', name: 'Pedales Shimano PD-M520', family: 'Refacciones', price: 54000, stock: 12, stockAlt: 7, transit: 0, min: 4, icon: 'p-pedal' },
        { id: 'b12', sku: 'HER-TOP', name: 'Multiherramienta Topeak', family: 'Accesorios', price: 82000, stock: 8, stockAlt: 4, transit: 0, min: 3, icon: 'p-tool' }
      ],
      customers: [
        { id: 'public', name: 'Público en general', rfc: '', credit: null, terms: 'Sin RFC' },
        { id: 'c1', name: 'María Fernanda Ruiz', rfc: 'RUFM900512Q3', phone: '55 1842 9021', credit: 1240000, terms: 'Crédito 30 días' },
        { id: 'c2', name: 'Taller La Cadena', rfc: 'TLC180203AB1', phone: '55 9034 1188', credit: 2661000, terms: 'Crédito 30 días' },
        { id: 'c3', name: 'Distribuidora Pedal', rfc: 'DPE150611K2', phone: '55 4471 2205', credit: 0, terms: 'Solo apartados' },
        { id: 'c4', name: 'Juan Pérez', rfc: 'PEPJ900101AB1', phone: '55 1842 7700', credit: 500000, terms: 'Crédito 30 días' }
      ],
      shift: {
        open: true, number: 12, openedAt: '08:02', tickets: 23,
        salesTotal: 1137000, cashSales: 693000, cardSales: 324000, transferSales: 120000,
        creditSales: 0, cashRefunds: 0,
        opening: 150000, withdrawals: 200000,
        counts: [4, 2, 5, 3, 2, 0, 2, 2, 0, 0, 0]
      },
      report: {
        daySales: 1894000,
        tickets: 37,
        payments: { cash: 984000, card: 632000, transfer: 278000, credit: 0 },
        chart: [1243000, 1389000, 1102000, 1654000, 1788000, 1512000, 1747000, 1480000, 1398000, 1832000, 1604000, 1728000, 1747000, 1894000],
        top: [
          { name: 'Servicio de ajuste general', units: 18, revenue: 810000 },
          { name: 'Cámara 29" Presta', units: 14, revenue: 208600 },
          { name: 'Cadena Shimano HG54 10v', units: 9, revenue: 620100 },
          { name: 'Casco Giro Register MIPS', units: 4, revenue: 756000 }
        ]
      },
      invoices: [
        { id: 'T-001283', time: '12:36', customer: 'Taller La Cadena', rfc: 'TLC180203AB1', total: 294800, status: 'Facturado', uuid: 'A1C9-4F20-8D31' },
        { id: 'T-001282', time: '12:12', customer: 'Público en general', rfc: '', total: 68900, status: 'Global' },
        { id: 'T-001281', time: '11:58', customer: 'María Fernanda Ruiz', rfc: 'RUFM900512Q3', total: 154700, status: 'Pendiente' },
        { id: 'T-001280', time: '11:42', customer: 'Público en general', rfc: '', total: 43000, status: 'Global' },
        { id: 'T-001279', time: '11:15', customer: 'Distribuidora Pedal', rfc: 'DPE150611K2', total: 894000, status: 'Pendiente' },
        { id: 'T-001278', time: '10:51', customer: 'Público en general', rfc: '', total: 24900, status: 'Global' },
        { id: 'T-001277', time: '10:20', customer: 'Público en general', rfc: '', total: 35000, status: 'Cancelado' }
      ],
      salesHistory: [
        {
          id: 'T-001283', time: '12:36', customer: 'Taller La Cadena', rfc: 'TLC180203AB1',
          total: 294800, method: 'card', methodLabel: 'Tarjeta', invoiced: true,
          lines: [
            { productId: 'b2', name: 'Cadena Shimano HG54 10v', sku: 'CAD-SH10', qty: 2, price: 68900, returned: 0 },
            { productId: 'b7', name: 'Luz trasera Flare R', sku: 'LUZ-FLR', qty: 1, price: 112000, returned: 0 },
            { productId: 'b3', name: 'Servicio de ajuste general', sku: 'SRV-AJU', qty: 1, price: 45000, returned: 0 }
          ]
        },
        {
          id: 'T-001281', time: '11:58', customer: 'María Fernanda Ruiz', rfc: 'RUFM900512Q3',
          total: 154700, method: 'cash', methodLabel: 'Efectivo', invoiced: false,
          lines: [
            { productId: 'b1', name: 'Cámara 29" Presta', sku: 'CAM-29P', qty: 2, price: 14900, returned: 0 },
            { productId: 'b5', name: 'Llanta Continental 700 × 28', sku: 'LLA-CO28', qty: 1, price: 124900, returned: 0 }
          ]
        },
        {
          id: 'T-001279', time: '11:15', customer: 'Distribuidora Pedal', rfc: 'DPE150611K2',
          total: 894000, method: 'transfer', methodLabel: 'Transferencia', invoiced: false,
          lines: [
            { productId: 'b4', name: 'Casco Giro Register MIPS', sku: 'CAS-GIR', qty: 4, price: 189000, returned: 0 },
            { productId: 'b10', name: 'Guantes Giro Bravo', sku: 'GUA-GIB', qty: 2, price: 69000, returned: 0 }
          ]
        },
        {
          id: 'T-001276', time: '10:05', customer: 'Taller La Cadena', rfc: 'TLC180203AB1',
          customerId: 'c2', total: 189000, method: 'credit', methodLabel: 'Crédito 30 días', invoiced: false,
          creditPaid: 50000, creditBalance: 139000, creditDue: isoDateInput(addDays(new Date(), 6)),
          lines: [
            { productId: 'b4', name: 'Casco Giro Register MIPS', sku: 'CAS-GIR', qty: 1, price: 189000, returned: 0 }
          ]
        },
        {
          id: 'T-001275', time: '09:52', customer: 'Juan Pérez', rfc: 'PEPJ900101AB1',
          customerId: 'c4', total: 50000, method: 'credit', methodLabel: 'Crédito 30 días', invoiced: false,
          creditPaid: 0, creditBalance: 50000, creditDue: isoDateInput(addDays(new Date(), 3)),
          lines: [
            { productId: 'b3', name: 'Servicio de ajuste general', sku: 'SRV-AJU', qty: 1, price: 50000, returned: 0 }
          ]
        },
        {
          id: 'T-001274', time: '09:36', customer: 'Juan Pérez', rfc: 'PEPJ900101AB1',
          customerId: 'c4', total: 30000, method: 'credit', methodLabel: 'Crédito 30 días', invoiced: false,
          creditPaid: 0, creditBalance: 30000, creditDue: isoDateInput(addDays(new Date(), 5)),
          lines: [
            { productId: 'b3', name: 'Servicio de ajuste general', sku: 'SRV-AJU', qty: 1, price: 30000, returned: 0 }
          ]
        },
        {
          id: 'T-001273', time: '09:18', customer: 'Juan Pérez', rfc: 'PEPJ900101AB1',
          customerId: 'c4', total: 20000, method: 'credit', methodLabel: 'Crédito 30 días', invoiced: false,
          creditPaid: 0, creditBalance: 20000, creditDue: isoDateInput(addDays(new Date(), 7)),
          lines: [
            { productId: 'b3', name: 'Servicio de ajuste general', sku: 'SRV-AJU', qty: 1, price: 20000, returned: 0 }
          ]
        }
      ],
      transfers: [
        {
          id: 'PED-0043', seq: 43, requester: 'principal', supplier: 'alterno',
          createdAt: new Date(Date.now() - 2 * 3600000).toISOString(), requestedBy: 'Ana Martínez',
          note: 'Reposición para la vitrina de accesorios.',
          lines: [
            { productId: 'b4', requested: 4, shipped: 0 },
            { productId: 'b10', requested: 6, shipped: 0 }
          ],
          transferGuide: null, receptionGuides: []
        },
        {
          id: 'PED-0042', seq: 42, requester: 'alterno', supplier: 'principal',
          createdAt: new Date(Date.now() - 2 * 86400000).toISOString(), requestedBy: 'Carlos Méndez',
          note: 'Reposición de cámaras y refacciones para la sucursal Norte.',
          lines: [
            { productId: 'b1', requested: 10, shipped: 10 },
            { productId: 'b2', requested: 4, shipped: 4 },
            { productId: 'b6', requested: 3, shipped: 3 }
          ],
          transferGuide: {
            id: 'GT-0042', createdAt: new Date(Date.now() - 86400000 - 4 * 3600000).toISOString(),
            shippedBy: 'Ana Martínez', note: 'Surtido completo. Embarque en una sola caja.'
          },
          receptionGuides: [
            {
              id: 'GR-0042-01', createdAt: new Date(Date.now() - 20 * 3600000).toISOString(),
              receivedBy: 'Carlos Méndez', note: 'Faltan 2 cámaras y 1 par de puños por llegar.',
              lines: [
                { productId: 'b1', qty: 8 },
                { productId: 'b2', qty: 4 },
                { productId: 'b6', qty: 2 }
              ]
            }
          ]
        },
        {
          id: 'PED-0031', seq: 31, requester: 'principal', supplier: 'alterno',
          createdAt: new Date(Date.now() - 10 * 86400000).toISOString(), requestedBy: 'Ana Martínez',
          note: 'Surtido de cascos y guantes para la sucursal Centro.',
          lines: [
            { productId: 'b4', requested: 4, shipped: 4 },
            { productId: 'b10', requested: 8, shipped: 8 }
          ],
          transferGuide: {
            id: 'GT-0031', createdAt: new Date(Date.now() - 10 * 86400000 + 3600000).toISOString(),
            shippedBy: 'Carlos Méndez', note: 'Guía completa.'
          },
          receptionGuides: [
            {
              id: 'GR-0031-01', createdAt: new Date(Date.now() - 9 * 86400000).toISOString(),
              receivedBy: 'Ana Martínez', note: 'Recepción completa sin diferencias.',
              lines: [
                { productId: 'b4', qty: 4 },
                { productId: 'b10', qty: 8 }
              ]
            }
          ]
        }
      ],
      transferSeq: 43
    },
    rlr: {
      id: 'rlr',
      short: 'Refacciones La Rueda',
      legal: 'Refacciones La Rueda, S. de R.L. de C.V.',
      rfc: 'RLR120918AB4',
      branch: 'Sucursal Norte',
      register: 'Caja 01',
      registerAlt: 'Caja 02',
      cashierAlt: 'Carlos Méndez',
      warehouseShort: 'Norte',
      warehouseAltShort: 'Centro',
      cashier: 'Ana Martínez',
      initials: 'AM',
      role: 'Cajera',
      serie: 'B',
      invoiceSerie: 'B',
      invoiceNextFolio: 118,
      globalInvoice: { tickets: 8, amount: 248500 },
      globalTicketCount: 8,
      csd: 'Vence 04 ago 2027',
      promo: { title: 'Promo vigente', text: 'Balatas de disco al 15% hasta el 31 oct' },
      products: [
        { id: 'r1', sku: 'CAD-428H', name: 'Cadena 428H 120L', family: 'Refacciones', price: 18900, stock: 46, stockAlt: 20, transit: 0, min: 12, icon: 'p-chain' },
        { id: 'r2', sku: 'BAL-DIS', name: 'Balatas de disco orgánicas', family: 'Frenos', price: 24900, stock: 34, stockAlt: 15, transit: 0, min: 10, icon: 'p-disc' },
        { id: 'r3', sku: 'CAM-26', name: 'Cámara 26 × 1.95', family: 'Llantas y cámaras', price: 9900, stock: 52, stockAlt: 30, transit: 0, min: 15, icon: 'p-tube' },
        { id: 'r4', sku: 'ACE-120', name: 'Aceite para cadena 120 ml', family: 'Mantenimiento', price: 8900, stock: 28, stockAlt: 9, transit: 0, min: 8, icon: 'p-tool' },
        { id: 'r5', sku: 'SRV-RUE', name: 'Servicio de rueda', family: 'Servicios', price: 35000, stock: 0, stockAlt: 0, transit: 0, min: 0, icon: 'p-wrench', service: true },
        { id: 'r6', sku: 'CAS-VIA', name: 'Casco urbano Vía', family: 'Cascos y protección', price: 89000, stock: 7, stockAlt: 3, transit: 0, min: 4, icon: 'p-helmet' },
        { id: 'r7', sku: 'LLA-20', name: 'Llanta 20 × 2.125', family: 'Llantas y cámaras', price: 39900, stock: 9, stockAlt: 5, transit: 0, min: 6, icon: 'p-tire' },
        { id: 'r8', sku: 'KIT-LED', name: 'Kit de luces LED', family: 'Iluminación', price: 42000, stock: 5, stockAlt: 2, transit: 0, min: 4, icon: 'p-light' }
      ],
      customers: [
        { id: 'public', name: 'Público en general', rfc: '', credit: null, terms: 'Sin RFC' },
        { id: 'c1', name: 'Taller El Rayo', rfc: 'TER210405LM8', phone: '81 2033 4470', credit: 1800000, terms: 'Crédito 30 días' },
        { id: 'c2', name: 'Moto Refacciones Sur', rfc: 'MRS160722PK4', phone: '81 4470 1182', credit: 861000, terms: 'Crédito 15 días' }
      ],
      shift: {
        open: true, number: 4, openedAt: '09:10', tickets: 11,
        salesTotal: 482000, cashSales: 236000, cardSales: 168000, transferSales: 78000,
        creditSales: 0, cashRefunds: 0,
        opening: 150000, withdrawals: 0,
        counts: [3, 1, 1, 1, 1, 0, 100, 0, 0, 0, 0]
      },
      report: {
        daySales: 806500,
        tickets: 21,
        payments: { cash: 476000, card: 238500, transfer: 92000, credit: 0 },
        chart: [712000, 684000, 795000, 741000, 902000, 814000, 760000, 868000, 735000, 918000, 842000, 795000, 864000, 806500],
        top: [
          { name: 'Balatas de disco orgánicas', units: 24, revenue: 597600 },
          { name: 'Cadena 428H 120L', units: 15, revenue: 283500 },
          { name: 'Servicio de rueda', units: 9, revenue: 315000 },
          { name: 'Cámara 26 × 1.95', units: 11, revenue: 108900 }
        ]
      },
      invoices: [
        { id: 'B-000411', time: '12:22', customer: 'Moto Refacciones Sur', rfc: 'MRS160722PK4', total: 84800, status: 'Pendiente' },
        { id: 'B-000410', time: '11:54', customer: 'Público en general', rfc: '', total: 37700, status: 'Global' },
        { id: 'B-000409', time: '11:20', customer: 'Taller El Rayo', rfc: 'TER210405LM8', total: 113900, status: 'Facturado', uuid: '7B22-90AE-1F04' },
        { id: 'B-000408', time: '10:43', customer: 'Público en general', rfc: '', total: 22900, status: 'Global' },
        { id: 'B-000407', time: '09:58', customer: 'Público en general', rfc: '', total: 42000, status: 'Cancelado' }
      ],
      salesHistory: [
        {
          id: 'B-000411', time: '12:22', customer: 'Moto Refacciones Sur', rfc: 'MRS160722PK4',
          total: 84800, method: 'cash', methodLabel: 'Efectivo', invoiced: false,
          lines: [
            { productId: 'r2', name: 'Balatas de disco orgánicas', sku: 'BAL-DIS', qty: 2, price: 24900, returned: 0 },
            { productId: 'r5', name: 'Servicio de rueda', sku: 'SRV-RUE', qty: 1, price: 35000, returned: 0 }
          ]
        },
        {
          id: 'B-000410', time: '11:54', customer: 'Público en general', rfc: '',
          total: 37700, method: 'card', methodLabel: 'Tarjeta', invoiced: false,
          lines: [
            { productId: 'r1', name: 'Cadena 428H 120L', sku: 'CAD-428H', qty: 1, price: 18900, returned: 0 },
            { productId: 'r3', name: 'Cámara 26 × 1.95', sku: 'CAM-26', qty: 1, price: 9900, returned: 0 },
            { productId: 'r4', name: 'Aceite para cadena 120 ml', sku: 'ACE-120', qty: 1, price: 8900, returned: 0 }
          ]
        },
        {
          id: 'B-000409', time: '11:20', customer: 'Taller El Rayo', rfc: 'TER210405LM8',
          total: 113900, method: 'transfer', methodLabel: 'Transferencia', invoiced: true,
          lines: [
            { productId: 'r6', name: 'Casco urbano Vía', sku: 'CAS-VIA', qty: 1, price: 89000, returned: 0 },
            { productId: 'r2', name: 'Balatas de disco orgánicas', sku: 'BAL-DIS', qty: 1, price: 24900, returned: 0 }
          ]
        },
        {
          id: 'B-000406', time: '09:35', customer: 'Moto Refacciones Sur', rfc: 'MRS160722PK4',
          customerId: 'c2', total: 89000, method: 'credit', methodLabel: 'Crédito 15 días', invoiced: false,
          creditPaid: 0, creditBalance: 89000, creditDue: isoDateInput(addDays(new Date(), 4)),
          lines: [
            { productId: 'r6', name: 'Casco urbano Vía', sku: 'CAS-VIA', qty: 1, price: 89000, returned: 0 }
          ]
        }
      ],
      transfers: [
        {
          id: 'PED-0115', seq: 115, requester: 'alterno', supplier: 'principal',
          createdAt: new Date(Date.now() - 3 * 3600000).toISOString(), requestedBy: 'Carlos Méndez',
          note: 'Pedido para exhibición de cadenas y lubricantes.',
          lines: [
            { productId: 'r1', requested: 8, shipped: 0 },
            { productId: 'r4', requested: 6, shipped: 0 }
          ],
          transferGuide: null, receptionGuides: []
        },
        {
          id: 'PED-0114', seq: 114, requester: 'alterno', supplier: 'principal',
          createdAt: new Date(Date.now() - 12 * 86400000).toISOString(), requestedBy: 'Carlos Méndez',
          note: 'Surtido de balatas y cámaras para la sucursal Centro.',
          lines: [
            { productId: 'r2', requested: 6, shipped: 6 },
            { productId: 'r3', requested: 6, shipped: 6 }
          ],
          transferGuide: {
            id: 'GT-0114', createdAt: new Date(Date.now() - 12 * 86400000 + 2 * 3600000).toISOString(),
            shippedBy: 'Ana Martínez', note: 'Guía completa.'
          },
          receptionGuides: [
            {
              id: 'GR-0114-01', createdAt: new Date(Date.now() - 11 * 86400000).toISOString(),
              receivedBy: 'Carlos Méndez', note: 'Recepción completa sin diferencias.',
              lines: [
                { productId: 'r2', qty: 6 },
                { productId: 'r3', qty: 6 }
              ]
            }
          ]
        }
      ],
      transferSeq: 115
    }
  };

  const VIEW_TITLES = {
    venta: 'Venta',
    turno: 'Turno y caja',
    inventario: 'Inventario',
    devoluciones: 'Devoluciones',
    pagos: 'Pagos y cobranza',
    reportes: 'Reportes',
    facturacion: 'Facturación',
    intercompany: 'Intercompany'
  };

  const state = {
    session: null,
    companyId: 'bdc',
    activeBranch: 'principal',
    view: 'venta',
    online: true,
    syncing: false,
    pending: 0,
    cart: [{ id: 'b1', qty: 2 }, { id: 'b2', qty: 1 }, { id: 'b3', qty: 1 }],
    search: '',
    family: 'Todas',
    customer: null,
    method: 'cash',
    lastAddedId: null,
    lastSale: null,
    managerView: false,
    inventoryWarehouse: 'principal',
    lowOnly: false,
    inventoryTab: 'stock',
    transferFilter: 'all',
    transferSearch: '',
    selectedTransferId: null,
    requestSupplier: null,
    requestDraft: [],
    requestSearchIndex: 0,
    fulfillDraft: {},
    receptionDraft: {},
    invoiceTarget: null,
    companyTarget: null,
    folios: { bdc: 1284, rlr: 412 },
    shifts: {},
    reports: {},
    invoices: {},
    salesHistory: {},
    branchMeta: {},
    transfers: {},
    transferSeq: {},
    globalIssued: {},
    intercompanyReceived: false,
    customerModalContext: 'sale',
    pendingSales: { bdc: [], rlr: [] },
    pendingSeq: { bdc: 1, rlr: 1 },
    layaways: {
      bdc: [
        {
          id: 'AP-0001', customerId: 'c2', customerName: 'Taller La Cadena',
          total: 243000, deposit: 48600, balance: 159000,
          method: 'card', methodLabel: 'Tarjeta',
          dueDate: isoDateInput(addDays(new Date(), 12)),
          createdAt: new Date(Date.now() - 9 * 86400000).toISOString(),
          lines: [
            { productId: 'b4', name: 'Casco Giro Register MIPS', sku: 'CAS-GIR', qty: 1, price: 189000 },
            { productId: 'b11', name: 'Pedales Shimano PD-M520', sku: 'PED-M52', qty: 1, price: 54000 }
          ],
          status: 'Activo'
        },
        {
          id: 'AP-0002', customerId: 'c1', customerName: 'María Fernanda Ruiz',
          total: 193300, deposit: 38660, balance: 154640,
          method: 'cash', methodLabel: 'Efectivo',
          dueDate: isoDateInput(addDays(new Date(), 38)),
          createdAt: new Date(Date.now() - 4 * 86400000).toISOString(),
          lines: [
            { productId: 'b6', name: 'Puños Ergon GP1', sku: 'PUN-ERG', qty: 1, price: 94500 },
            { productId: 'b10', name: 'Guantes Giro Bravo', sku: 'GUA-GIB', qty: 1, price: 69000 },
            { productId: 'b1', name: 'Cámara 29" Presta', sku: 'CAM-29P', qty: 2, price: 14900 }
          ],
          status: 'Activo'
        }
      ],
      rlr: [
        {
          id: 'AP-0001', customerId: 'c1', customerName: 'Taller El Rayo',
          total: 128900, deposit: 25780, balance: 103120,
          method: 'cash', methodLabel: 'Efectivo',
          dueDate: isoDateInput(addDays(new Date(), 9)),
          createdAt: new Date(Date.now() - 6 * 86400000).toISOString(),
          lines: [
            { productId: 'r6', name: 'Casco urbano Vía', sku: 'CAS-VIA', qty: 1, price: 89000 },
            { productId: 'r7', name: 'Llanta 20 × 2.125', sku: 'LLA-20', qty: 1, price: 39900 }
          ],
          status: 'Activo'
        }
      ]
    },
    layawaySeq: { bdc: 3, rlr: 2 },
    payments: {
      bdc: [
        {
          id: 'PG-0001', type: 'layaway', targetId: 'AP-0001', customerName: 'Taller La Cadena',
          amount: 35400, method: 'cash', methodLabel: 'Efectivo',
          balanceBefore: 194400, balanceAfter: 159000, shiftNumber: 11,
          appliedTotal: 35400, unapplied: 0,
          allocations: [
            { type: 'layaway', targetId: 'AP-0001', amount: 35400, balanceBefore: 194400, balanceAfter: 159000 }
          ],
          stampStatus: 'stamped', uuid: 'F3A8-7C21-9D04', stampedAt: new Date(Date.now() - 82800000).toISOString(),
          note: 'Abono en mostrador', createdAt: new Date(Date.now() - 86400000).toISOString()
        },
        {
          id: 'PG-0002', type: 'credit', targetId: 'T-001276', customerName: 'Taller La Cadena',
          amount: 50000, method: 'transfer', methodLabel: 'Transferencia',
          balanceBefore: 189000, balanceAfter: 139000, shiftNumber: 11,
          appliedTotal: 50000, unapplied: 0,
          allocations: [
            { type: 'credit', targetId: 'T-001276', amount: 50000, balanceBefore: 189000, balanceAfter: 139000 }
          ],
          stampStatus: 'stamped', uuid: 'C61E-2B87-4A15', stampedAt: new Date(Date.now() - 81000000).toISOString(),
          note: '', createdAt: new Date(Date.now() - 86400000).toISOString()
        }
      ],
      rlr: []
    },
    paymentSeq: { bdc: 3, rlr: 1 },
    paymentTarget: null,
    paymentDraft: null,
    paymentDetailId: null,
    paymentFilter: 'all',
    paymentSearch: '',
    returns: { bdc: [], rlr: [] },
    returnSeq: { bdc: 1, rlr: 1 },
    returnSaleId: null,
    returnQty: [],
    returnReason: '',
    returnResolution: 'refund',
    returnRefund: '',
    returnRestock: true,
    returnSuccess: null,
    exchangeCart: [],
    exchangeSearch: '',
    confirmCallback: null
  };

  const currencyFormat = new Intl.NumberFormat('es-MX', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  const timeFormat = new Intl.DateTimeFormat('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });

  const dateFormat = new Intl.DateTimeFormat('es-MX', {
    weekday: 'short',
    day: 'numeric',
    month: 'short'
  });

  let printTimer = null;

  function money(cents) {
    const safe = Number.isFinite(cents) ? Math.round(cents) : 0;
    return (safe < 0 ? '-' : '') + '$' + currencyFormat.format(Math.abs(safe) / 100);
  }

  function compactMoney(cents) {
    const pesos = cents / 100;
    if (pesos >= 1000) {
      const k = pesos / 1000;
      return '$' + (k >= 10 ? Math.round(k) : k.toFixed(1).replace('.0', '')) + 'k';
    }
    return '$' + Math.round(pesos);
  }

  function toCents(value) {
    const parsed = Number.parseFloat(String(value).replace(/[^0-9.-]/g, ''));
    return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 100) : 0;
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char]));
  }

  function normalize(value) {
    return String(value).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  function company() {
    return COMPANIES[state.companyId];
  }

  function activeBranch() {
    return state.session && state.session.branch ? state.session.branch : (state.activeBranch || 'principal');
  }

  function branchKey(companyId = state.companyId, branch = activeBranch()) {
    return companyId + ':' + branch;
  }

  function branchInfo(branch = activeBranch()) {
    const c = company();
    const alt = branch === 'alterno';
    const short = alt ? c.warehouseAltShort : c.warehouseShort;
    return {
      key: alt ? 'alterno' : 'principal',
      role: alt ? 'Sucursal' : 'Matriz',
      short,
      label: (alt ? 'Sucursal ' : 'Matriz ') + short,
      register: alt ? (c.registerAlt || c.register) : c.register,
      cashier: alt ? (c.cashierAlt || c.cashier) : c.cashier,
      warehouse: alt ? 'alterno' : 'principal'
    };
  }

  function branchLabel(branch = activeBranch()) {
    return branchInfo(branch).label;
  }

  function currentShift() {
    return state.shifts[branchKey()];
  }

  function currentReport() {
    return state.reports[branchKey()];
  }

  function currentGlobalInvoice() {
    const meta = state.branchMeta[branchKey()];
    return meta ? meta.globalInvoice : company().globalInvoice;
  }

  function products() {
    return company().products;
  }

  function productById(id) {
    return products().find((product) => product.id === id);
  }

  function cartLines() {
    return state.cart
      .map((line) => {
        const product = productById(line.id);
        return product ? { product, qty: line.qty } : null;
      })
      .filter(Boolean);
  }

  function cartTotal() {
    return cartLines().reduce((sum, line) => sum + line.product.price * line.qty, 0);
  }

  function cartCount() {
    return state.cart.reduce((sum, line) => sum + line.qty, 0);
  }

  function formatFolio() {
    return company().serie + '-' + String(state.folios[state.companyId]).padStart(6, '0');
  }

  function todayLong() {
    return new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date());
  }

  function warehouseLabel(key) {
    const c = company();
    if (key === 'principal') return 'Almacén ' + c.warehouseShort;
    if (key === 'alterno') return 'Almacén ' + c.warehouseAltShort;
    return 'Inventario en tránsito';
  }

  function stockFor(product, warehouse) {
    if (product.service) return 0;
    if (warehouse === 'alterno') return product.stockAlt;
    if (warehouse === 'transito') return product.transit;
    return product.stock;
  }

  function adjustStock(productId, warehouse, delta) {
    const product = productById(productId);
    if (!product || product.service) return;
    const key = warehouse === 'alterno' ? 'stockAlt' : warehouse === 'transito' ? 'transit' : 'stock';
    product[key] = Math.max(0, product[key] + delta);
  }

  function warehouseBodegaLabel(key) {
    const c = company();
    if (key === 'principal') return 'Bodega ' + c.warehouseShort + ' · Matriz';
    if (key === 'alterno') return 'Bodega ' + c.warehouseAltShort;
    return 'Inventario en tránsito';
  }

  function warehouseShortName(key) {
    const c = company();
    if (key === 'principal') return c.warehouseShort;
    if (key === 'alterno') return c.warehouseAltShort;
    return 'En tránsito';
  }

  function transferDocs() {
    return state.transfers[state.companyId] || [];
  }

  function transferById(id) {
    return transferDocs().find((transfer) => transfer.id === id) || null;
  }

  function transferReceivedFor(productId, transfer) {
    return (transfer.receptionGuides || []).reduce((sum, guide) => {
      return sum + (guide.lines || []).reduce((lineSum, line) => {
        return lineSum + (line.productId === productId ? line.qty : 0);
      }, 0);
    }, 0);
  }

  function transferTotals(transfer) {
    const requested = transfer.lines.reduce((sum, line) => sum + line.requested, 0);
    const shipped = transfer.lines.reduce((sum, line) => sum + (line.shipped || 0), 0);
    const received = transfer.lines.reduce((sum, line) => sum + transferReceivedFor(line.productId, transfer), 0);
    return { requested, shipped, received, pending: Math.max(0, shipped - received) };
  }

  function transferStatus(transfer) {
    if (!transfer.transferGuide) return 'solicitud';
    const totals = transferTotals(transfer);
    if (totals.received <= 0) return 'en_transito';
    if (totals.pending === 0) return 'recibida';
    return 'recepcion_parcial';
  }

  function transferStatusMeta(transfer) {
    return {
      solicitud: { label: 'Por surtir', className: 'warn' },
      en_transito: { label: 'En tránsito', className: 'info' },
      recepcion_parcial: { label: 'Recepción parcial', className: 'warn' },
      recibida: { label: 'Recibida', className: 'ok' }
    }[transferStatus(transfer)];
  }

  function transferLastActivity(transfer) {
    const dates = [transfer.createdAt];
    if (transfer.transferGuide) dates.push(transfer.transferGuide.createdAt);
    (transfer.receptionGuides || []).forEach((guide) => dates.push(guide.createdAt));
    return Math.max(...dates.map((value) => new Date(value).getTime()));
  }

  function sortedTransfers() {
    return transferDocs().slice().sort((a, b) => transferLastActivity(b) - transferLastActivity(a));
  }

  function transferDateLabel(value) {
    return paymentDateLabel(value);
  }

  function costOf(product) {
    return Math.round(product.price * 0.62);
  }

  function expectedCash() {
    const shift = currentShift();
    return shift.opening + shift.cashSales - shift.withdrawals - (shift.cashRefunds || 0);
  }

  function pendingSales() {
    return state.pendingSales[branchKey()] || [];
  }

  function pendingSaleCount() {
    return pendingSales().length;
  }

  function salesHistory() {
    return state.salesHistory[branchKey()] || [];
  }

  function addDays(date, days) {
    const next = new Date(date);
    next.setDate(next.getDate() + days);
    return next;
  }

  function shortDate(value) {
    const date = value instanceof Date ? value : new Date(value + 'T12:00:00');
    return new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
  }

  function creditTermDays(terms) {
    const match = String(terms || '').match(/\d+/);
    return match ? Number(match[0]) : 30;
  }

  function creditDueLabel(terms) {
    return shortDate(addDays(new Date(), creditTermDays(terms)));
  }

  function paymentMethodLabel(method) {
    return {
      cash: 'Efectivo',
      card: 'Tarjeta',
      transfer: 'Transferencia',
      mixed: 'Pago mixto',
      credit: 'Crédito'
    }[method] || 'Efectivo';
  }

  function alternateBranchSeed(c) {
    const shift = clone(c.shift);
    shift.number = Math.max(1, shift.number - 7);
    shift.openedAt = '08:45';
    shift.tickets = Math.max(4, Math.round(shift.tickets * 0.32));
    shift.salesTotal = Math.round(shift.salesTotal * 0.34);
    shift.cashSales = Math.round(shift.cashSales * 0.38);
    shift.cardSales = Math.round(shift.cardSales * 0.3);
    shift.transferSales = Math.round(shift.transferSales * 0.25);
    shift.creditSales = 0;
    shift.cashRefunds = 0;
    shift.opening = 100000;
    shift.withdrawals = 0;
    shift.counts = shift.counts.map(() => 0);

    const report = clone(c.report);
    report.daySales = Math.round(report.daySales * 0.34);
    report.tickets = Math.max(6, Math.round(report.tickets * 0.3));
    report.payments = Object.fromEntries(Object.entries(report.payments).map(([key, value]) => [key, Math.round(value * 0.34)]));
    report.chart = report.chart.map((value) => Math.round(value * 0.34));
    report.top = report.top.map((row) => ({
      ...row,
      units: Math.max(1, Math.round(row.units * 0.35)),
      revenue: Math.round(row.revenue * 0.3)
    }));

    const sellable = c.products.filter((product) => !product.service);
    const first = sellable[0] || c.products[0];
    const second = sellable[1] || first;
    const third = sellable[2] || second;
    const firstTotal = first.price + second.price * 2;
    const secondTotal = third.price;
    const customer = c.customers[0] || { name: 'Público en general', rfc: '' };
    const saleA = {
      id: c.invoiceSerie + '-000801', time: '11:22', customer: customer.name, rfc: customer.rfc || '',
      total: firstTotal, method: 'cash', methodLabel: 'Efectivo', invoiced: true,
      lines: [
        { productId: first.id, name: first.name, sku: first.sku, qty: 1, price: first.price, returned: 0 },
        { productId: second.id, name: second.name, sku: second.sku, qty: 2, price: second.price, returned: 0 }
      ]
    };
    const saleB = {
      id: c.invoiceSerie + '-000800', time: '10:08', customer: 'Público en general', rfc: '',
      total: secondTotal, method: 'card', methodLabel: 'Tarjeta', invoiced: false,
      lines: [{ productId: third.id, name: third.name, sku: third.sku, qty: 1, price: third.price, returned: 0 }]
    };
    const invoiceBase = c.invoices[0] || {};
    const invoices = [
      { ...clone(invoiceBase), id: saleA.id, time: saleA.time, customer: saleA.customer, rfc: saleA.rfc, total: saleA.total, status: 'Facturado', uuid: 'B7D2-91AC-4E10' },
      { ...clone(invoiceBase), id: saleB.id, time: saleB.time, customer: saleB.customer, rfc: saleB.rfc, total: saleB.total, status: 'Pendiente' },
      { ...clone(invoiceBase), id: c.invoiceSerie + '-000799', time: '09:47', customer: 'Público en general', rfc: '', total: secondTotal, status: 'Global' }
    ];

    return {
      shift,
      report,
      invoices,
      salesHistory: [saleA, saleB],
      branchMeta: {
        globalInvoice: { tickets: 1, amount: secondTotal },
        globalTicketCount: 1
      }
    };
  }

  function hydrate() {
    Object.keys(COMPANIES).forEach((id) => {
      const c = COMPANIES[id];
      const principal = id + ':principal';
      const alternate = id + ':alterno';
      state.shifts[principal] = clone(c.shift);
      state.reports[principal] = clone(c.report);
      state.invoices[principal] = clone(c.invoices);
      state.salesHistory[principal] = clone(c.salesHistory);
      state.branchMeta[principal] = { globalInvoice: clone(c.globalInvoice), globalTicketCount: c.globalTicketCount };
      state.globalIssued[principal] = false;

      const alt = alternateBranchSeed(c);
      state.shifts[alternate] = alt.shift;
      state.reports[alternate] = alt.report;
      state.invoices[alternate] = alt.invoices;
      state.salesHistory[alternate] = alt.salesHistory;
      state.branchMeta[alternate] = alt.branchMeta;
      state.globalIssued[alternate] = false;

      [
        ['pendingSales', () => []],
        ['layaways', () => []],
        ['payments', () => []],
        ['returns', () => []],
        ['pendingSeq', () => 1],
        ['layawaySeq', () => 1],
        ['paymentSeq', () => 1],
        ['returnSeq', () => 1]
      ].forEach(([name, factory]) => {
        const map = state[name];
        map[principal] = map[id] !== undefined ? map[id] : factory();
        if (map[alternate] === undefined) map[alternate] = factory();
        delete map[id];
      });

      state.transfers[id] = clone(c.transfers);
      state.transferSeq[id] = c.transferSeq;
    });
  }

  function readSessionUser() {
    try {
      const username = sessionStorage.getItem(SESSION_KEY);
      if (!username) return null;
      if (USERS[username]) return USERS[username];
      sessionStorage.removeItem(SESSION_KEY);
      return null;
    } catch (error) {
      return null;
    }
  }

  function writeSession(username) {
    try {
      sessionStorage.setItem(SESSION_KEY, username);
    } catch (error) {
      return;
    }
  }

  function clearStoredSession() {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch (error) {
      return;
    }
  }

  function setAuthState(active) {
    const app = byId('app');
    document.body.classList.remove('auth-pending', 'auth-in', 'auth-out');
    document.body.classList.add(active ? 'auth-in' : 'auth-out');
    app.setAttribute('aria-hidden', active ? 'false' : 'true');
    app.inert = !active;
    byId('loginScreen').setAttribute('aria-hidden', active ? 'true' : 'false');
    if (active) {
      setTimeout(() => focusSaleSearch(), 70);
    } else {
      renderLoginContext();
      clearLoginFieldErrors();
      setTimeout(() => byId('loginUser').focus({ preventScroll: true }), 70);
    }
  }

  function clearLoginFieldErrors() {
    ['loginUser', 'loginPassword'].forEach((id) => {
      const input = byId(id);
      input.removeAttribute('aria-invalid');
      input.closest('.login-input').classList.remove('has-error');
    });
  }

  function markLoginInvalid(id) {
    const input = byId(id);
    input.setAttribute('aria-invalid', 'true');
    input.closest('.login-input').classList.add('has-error');
  }

  function setLoginMessage(message, variant) {
    const element = byId('loginMessage');
    element.textContent = message || '';
    element.className = 'login-message' + (variant === 'info' ? ' is-info' : '');
    element.hidden = !message;
  }

  function toggleLoginPassword() {
    const input = byId('loginPassword');
    const toggle = byId('loginTogglePassword');
    const showing = input.type === 'text';
    input.type = showing ? 'password' : 'text';
    toggle.classList.toggle('is-active', !showing);
    toggle.setAttribute('aria-pressed', String(!showing));
    toggle.setAttribute('aria-label', showing ? 'Mostrar contraseña' : 'Ocultar contraseña');
    input.focus({ preventScroll: true });
  }

  function fillLoginDemo(username) {
    const user = USERS[username];
    if (!user) return;
    clearLoginFieldErrors();
    byId('loginUser').value = user.username;
    byId('loginPassword').value = user.password;
    setLoginMessage('Credenciales cargadas. Presiona Entrar a caja.', 'info');
    byId('loginSubmit').focus({ preventScroll: true });
  }

  function enterSession(user) {
    state.session = user;
    state.activeBranch = user.branch || 'principal';
    state.inventoryWarehouse = state.activeBranch;
    state.paymentDraft = null;
    state.paymentDetailId = null;
    writeSession(user.username);
    byId('loginPassword').value = '';
    byId('loginMessage').hidden = true;
    setAuthState(true);
    renderAll();
    showToast('Hola, ' + user.name.split(' ')[0] + '. ' + branchInfo().label + ', ' + branchInfo().register + ' lista para operar.');
  }

  function handleLogin(event) {
    event.preventDefault();
    clearLoginFieldErrors();
    const username = byId('loginUser').value.trim().toLowerCase();
    const password = byId('loginPassword').value;
    if (!username) markLoginInvalid('loginUser');
    if (!password) markLoginInvalid('loginPassword');
    if (!username || !password) {
      setLoginMessage('Escribe tu usuario y contraseña para continuar.');
      byId(!username ? 'loginUser' : 'loginPassword').focus();
      return;
    }
    const user = USERS[username];
    if (!user || user.password !== password) {
      markLoginInvalid('loginUser');
      markLoginInvalid('loginPassword');
      setLoginMessage('Usuario o contraseña incorrectos. Revisa los datos e inténtalo de nuevo.');
      byId('loginPassword').focus();
      byId('loginPassword').select();
      return;
    }
    enterSession(user);
  }

  function renderSessionModal() {
    const user = state.session;
    if (!user) return;
    const c = company();
    const shift = currentShift();
    byId('sessionAvatar').textContent = user.initials;
    byId('sessionName').textContent = user.name;
    byId('sessionAccount').textContent = '@' + user.username + ' · ' + user.role;
    byId('sessionCompany').textContent = c.short;
    byId('sessionBranch').textContent = branchInfo().label;
    byId('sessionShift').textContent = branchInfo().register + ' · Turno ' + shift.number;
    byId('sessionAccess').textContent = user.access;
    byId('sessionLiveText').textContent = shift.open ? 'En caja' : 'Turno cerrado';
    byId('sessionLive').classList.toggle('is-closed', !shift.open);
  }

  function openSessionModal() {
    if (!state.session) return;
    renderSessionModal();
    openModal('sessionModal', 'sessionCancelBtn');
  }

  function closeAllModals() {
    document.querySelectorAll('.modal-layer.is-open').forEach((layer) => closeModal(layer.id));
  }

  function performLogout() {
    closeAllModals();
    closeTicketDrawer();
    closePopovers();
    byId('toasts').innerHTML = '';
    resetSaleDraft();
    state.session = null;
    state.activeBranch = 'principal';
    state.paymentDraft = null;
    state.paymentDetailId = null;
    state.paymentTarget = null;
    clearStoredSession();
    setAuthState(false);
    byId('loginForm').reset();
    byId('loginPassword').type = 'password';
    const toggle = byId('loginTogglePassword');
    toggle.classList.remove('is-active');
    toggle.setAttribute('aria-pressed', 'false');
    toggle.setAttribute('aria-label', 'Mostrar contraseña');
    clearLoginFieldErrors();
    setLoginMessage('Sesión cerrada. Ingresa de nuevo para continuar.', 'info');
  }

  function requestLogout() {
    if (!state.session) return;
    if (state.cart.length) {
      openConfirm({
        title: 'Cerrar sesión',
        message: 'El ticket en curso tiene ' + cartCount() + (cartCount() === 1 ? ' artículo' : ' artículos') +
          ' por ' + money(cartTotal()) + '. Al cerrar sesión se descartará. Las ventas pendientes y la caja permanecen en el equipo.',
        confirmLabel: 'Descartar y cerrar sesión',
        onConfirm: performLogout
      });
      return;
    }
    performLogout();
  }

  function init() {
    hydrate();
    state.session = readSessionUser();
    state.activeBranch = state.session && state.session.branch ? state.session.branch : 'principal';
    state.inventoryWarehouse = state.activeBranch;
    bindEvents();
    setAuthState(Boolean(state.session));
    document.body.dataset.view = state.view;
    renderAll();
    updateClock();
    setInterval(updateClock, 10000);
  }

  function bindEvents() {
    document.addEventListener('click', handleGlobalClick);
    document.addEventListener('keydown', handleKeydown);

    byId('loginForm').addEventListener('submit', handleLogin);
    ['loginUser', 'loginPassword'].forEach((id) => {
      byId(id).addEventListener('input', () => {
        byId(id).removeAttribute('aria-invalid');
        byId(id).closest('.login-input').classList.remove('has-error');
        byId('loginMessage').hidden = true;
      });
    });
    byId('loginTogglePassword').addEventListener('click', toggleLoginPassword);
    byId('loginHelp').addEventListener('click', () => {
      setLoginMessage('Pide a la administración que restablezca tu acceso. En esta demo puedes usar una cuenta de acceso rápido.', 'info');
    });
    document.querySelectorAll('[data-demo-user]').forEach((button) => {
      button.addEventListener('click', () => fillLoginDemo(button.dataset.demoUser));
    });

    byId('productSearch').addEventListener('input', (event) => {
      state.search = event.target.value;
      renderProducts();
    });

    byId('productSearch').addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        const first = byId('productGrid').querySelector('[data-product]');
        if (first) addProduct(first.dataset.product);
      }
      if (event.key === 'Escape') {
        event.target.value = '';
        state.search = '';
        renderProducts();
      }
    });

    byId('productGrid').addEventListener('click', (event) => {
      const card = event.target.closest('[data-product]');
      if (card) addProduct(card.dataset.product);
    });

    byId('familyBar').addEventListener('click', (event) => {
      const chip = event.target.closest('[data-family]');
      if (!chip) return;
      state.family = chip.dataset.family;
      renderFamilies();
      renderProducts();
    });

    byId('clearSearchBtn').addEventListener('click', () => {
      state.search = '';
      byId('productSearch').value = '';
      renderProducts();
      byId('productSearch').focus();
    });

    byId('scanBtn').addEventListener('click', () => {
      showToast('Lector listo. Escanea un código de barras o busca por SKU.');
      byId('productSearch').focus();
    });

    byId('ticketLines').addEventListener('click', (event) => {
      const button = event.target.closest('[data-act]');
      if (!button) return;
      const productId = button.dataset.pid;
      const action = button.dataset.act;
      if (action === 'inc') changeQuantity(productId, 1);
      if (action === 'dec') changeQuantity(productId, -1);
      if (action === 'remove') removeFromCart(productId);
    });

    byId('payBtn').addEventListener('click', openPayModal);
    byId('ticketCustomerBtn').addEventListener('click', () => openCustomerModal('sale'));
    byId('layawayBtn').addEventListener('click', handleLayaway);
    byId('creditBtn').addEventListener('click', handleCredit);
    byId('pendingSaleBtn').addEventListener('click', parkSale);
    byId('newSaleBtn').addEventListener('click', startNewSale);
    byId('pendingBtn').addEventListener('click', openPendingModal);
    byId('shiftPendingTag').addEventListener('click', openPendingModal);
    byId('pendingList').addEventListener('click', handlePendingAction);
    byId('pendingNewSaleBtn').addEventListener('click', () => {
      closeModal('pendingModal');
      startNewSale();
    });

    byId('ticketToggle').addEventListener('click', openTicketDrawer);
    byId('ticketCloseBtn').addEventListener('click', closeTicketDrawer);
    byId('ticketBackdrop').addEventListener('click', closeTicketDrawer);

    byId('customerSearch').addEventListener('input', renderCustomers);
    byId('customerList').addEventListener('click', (event) => {
      const item = event.target.closest('[data-customer]');
      if (!item) return;
      const customer = company().customers.find((entry) => entry.id === item.dataset.customer);
      selectCustomer(customer);
    });
    byId('newCustomerBtn').addEventListener('click', showCustomerForm);
    byId('cancelCustomerBtn').addEventListener('click', hideCustomerForm);
    byId('saveCustomerBtn').addEventListener('click', saveNewCustomer);

    byId('layawayTerm').addEventListener('change', updateLayawayDue);
    byId('layawayDate').addEventListener('change', updateLayawayDue);
    byId('confirmLayaway').addEventListener('click', confirmLayaway);
    byId('layawayNewSaleBtn').addEventListener('click', () => {
      closeModal('layawayModal');
      startNewSale();
    });

    byId('confirmCredit').addEventListener('click', confirmCreditSale);

    byId('confirmActionOk').addEventListener('click', confirmAction);

    byId('returnSearchBtn').addEventListener('click', searchReturnSale);
    byId('returnSearch').addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        searchReturnSale();
      }
    });
    byId('returnRecentList').addEventListener('click', (event) => {
      const button = event.target.closest('[data-return-sale]');
      if (!button) return;
      openReturnSale(button.dataset.returnSale);
    });
    byId('returnSaleDetail').addEventListener('click', (event) => {
      const button = event.target.closest('[data-return-act]');
      if (!button) return;
      changeReturnQty(Number(button.dataset.index), button.dataset.returnAct === 'inc' ? 1 : -1);
    });
    byId('returnReason').addEventListener('change', (event) => {
      state.returnReason = event.target.value;
    });
    byId('returnRefund').addEventListener('change', (event) => {
      state.returnRefund = event.target.value;
    });
    byId('returnRestock').addEventListener('change', (event) => {
      state.returnRestock = event.target.checked;
    });
    byId('returnResolution').addEventListener('click', (event) => {
      const button = event.target.closest('[data-return-resolution]');
      if (!button || button.dataset.returnResolution === state.returnResolution) return;
      state.returnResolution = button.dataset.returnResolution;
      renderReturns();
    });
    byId('exchangeSearch').addEventListener('input', (event) => {
      state.exchangeSearch = event.target.value;
      renderExchangePicker();
    });
    byId('exchangeProducts').addEventListener('click', (event) => {
      const button = event.target.closest('[data-exchange-add]');
      if (!button) return;
      addExchangeProduct(button.dataset.exchangeAdd);
    });
    byId('exchangeLines').addEventListener('click', (event) => {
      const button = event.target.closest('[data-exchange-act]');
      if (!button) return;
      changeExchangeQty(button.dataset.exchangeId, button.dataset.exchangeAct === 'inc' ? 1 : -1);
    });
    byId('registerReturn').addEventListener('click', openReturnAuth);
    byId('confirmReturnAuth').addEventListener('click', confirmReturnAuth);

    byId('paymentFilter').addEventListener('click', (event) => {
      const button = event.target.closest('[data-payment-filter]');
      if (!button) return;
      state.paymentFilter = button.dataset.paymentFilter;
      renderPayments();
    });
    byId('paymentSearch').addEventListener('input', (event) => {
      state.paymentSearch = event.target.value;
      renderPayments();
    });
    byId('paymentList').addEventListener('click', (event) => {
      const button = event.target.closest('[data-payment-target]');
      if (!button) return;
      const parts = button.dataset.paymentTarget.split(':');
      openAccountPayment(parts[0], parts[1]);
    });
    byId('newPaymentBtn').addEventListener('click', openNewPayment);
    byId('paymentCustomer').addEventListener('input', handlePaymentCustomerInput);
    byId('paymentCustomer').addEventListener('keydown', handlePaymentCustomerKeydown);
    byId('paymentCustomer').addEventListener('focus', handlePaymentCustomerFocus);
    byId('paymentCustomer').addEventListener('blur', () => {
      setTimeout(() => {
        const active = document.activeElement;
        if (!active || !active.closest || !active.closest('#paymentCustomerCombobox')) closePaymentCustomerResults();
      }, 120);
    });
    byId('paymentCustomerClear').addEventListener('click', () => clearPaymentCustomerSelection(true));
    byId('paymentCustomerResults').addEventListener('mousedown', (event) => event.preventDefault());
    byId('paymentCustomerResults').addEventListener('click', handlePaymentCustomerResultsClick);
    byId('paymentModal').addEventListener('click', (event) => {
      if (!event.target.closest('#paymentCustomerCombobox')) closePaymentCustomerResults();
    });
    byId('paymentInvoiceList').addEventListener('change', handlePaymentInvoiceChange);
    byId('paymentInvoiceList').addEventListener('input', handlePaymentInvoiceInput);
    byId('paymentInvoiceList').addEventListener('click', handlePaymentInvoiceClick);
    byId('paymentAutoApply').addEventListener('click', handlePaymentAutoApply);
    byId('paymentRecent').addEventListener('click', (event) => {
      const item = event.target.closest('[data-payment-detail]');
      if (!item) return;
      openPaymentDetail(item.dataset.paymentDetail);
    });
    byId('stampPaymentBtn').addEventListener('click', stampCurrentPayment);
    byId('paymentQuick').addEventListener('click', (event) => {
      const button = event.target.closest('[data-payment-quick]');
      if (!button) return;
      byId('paymentAmount').value = (Number(button.dataset.paymentQuick) / 100).toFixed(2);
      if (state.paymentDraft) state.paymentDraft.auto = true;
      distributePaymentDraft(Number(button.dataset.paymentQuick));
      byId('paymentAmount').focus();
    });
    byId('paymentAmount').addEventListener('input', updatePaymentDraft);
    byId('paymentMethod').addEventListener('change', handlePaymentMethodChange);
    byId('paymentBank').addEventListener('change', updatePaymentSummary);
    byId('paymentCardReference').addEventListener('input', updatePaymentSummary);
    byId('confirmAccountPayment').addEventListener('click', confirmAccountPayment);

    byId('companySwitchBtn').addEventListener('click', openCompanyModal);
    byId('companyList').addEventListener('click', (event) => {
      const option = event.target.closest('[data-company]');
      if (!option) return;
      if (option.dataset.company === state.companyId) {
        showToast('Ya estás operando en esta empresa.');
        return;
      }
      state.companyTarget = option.dataset.company;
      byId('companyTargetName').textContent = COMPANIES[state.companyTarget].short;
      byId('companyList').hidden = true;
      byId('companyConfirm').hidden = false;
      byId('confirmCompanyBtn').focus();
    });
    byId('companyCancelBtn').addEventListener('click', resetCompanyModal);
    byId('confirmCompanyBtn').addEventListener('click', confirmCompanySwitch);

    document.querySelectorAll('.method').forEach((button) => {
      button.addEventListener('click', () => {
        state.method = button.dataset.method;
        updatePayMethod();
      });
    });

    ['cashReceived', 'mixedCash', 'mixedCard'].forEach((id) => {
      byId(id).addEventListener('input', updatePayValidation);
    });

    byId('quickCash').addEventListener('click', (event) => {
      const button = event.target.closest('[data-cash]');
      if (!button) return;
      byId('cashReceived').value = (Number(button.dataset.cash) / 100).toFixed(2);
      updatePayValidation();
    });

    byId('confirmPay').addEventListener('click', confirmPayment);
    byId('reprintBtn').addEventListener('click', reprintLastTicket);
    byId('successNewSaleBtn').addEventListener('click', () => {
      closeModal('payModal');
      startNewSale();
    });

    byId('connectionBtn').addEventListener('click', (event) => {
      event.stopPropagation();
      togglePopover('connectionPopover', 'connectionBtn');
    });
    byId('printerBtn').addEventListener('click', (event) => {
      event.stopPropagation();
      togglePopover('printerPopover', 'printerBtn');
    });
    byId('syncDetailsBtn').addEventListener('click', (event) => {
      event.stopPropagation();
      openPopover('connectionPopover', 'connectionBtn');
    });
    byId('offlineToggle').addEventListener('change', (event) => {
      setOnline(!event.target.checked);
    });
    byId('syncNowBtn').addEventListener('click', syncPending);
    byId('reprintLastBtn').addEventListener('click', reprintLastTicket);

    byId('countTableBody').addEventListener('input', (event) => {
      const input = event.target.closest('.count-input');
      if (!input) return;
      const index = Number(input.dataset.index);
      const qty = Math.max(0, Number.parseInt(input.value, 10) || 0);
      currentShift().counts[index] = qty;
      const row = input.closest('tr');
      const amount = row.querySelector('.amount');
      if (amount) amount.textContent = money(DENOMS[index].value * qty);
      updateCountSummary();
    });

    byId('managerToggle').addEventListener('change', (event) => {
      state.managerView = event.target.checked;
      updateCountSummary();
    });

    byId('clearCountBtn').addEventListener('click', clearCount);
    byId('closeShiftBtn').addEventListener('click', handleShiftButton);
    byId('corteXBtn').addEventListener('click', openCorteX);
    byId('confirmCloseShift').addEventListener('click', confirmCloseShift);
    byId('printCorteX').addEventListener('click', () => {
      closeModal('corteXLayer');
      showToast('Corte X enviado a POS80.');
    });

    byId('warehouseBar').addEventListener('click', (event) => {
      const tab = event.target.closest('[data-warehouse]');
      if (!tab) return;
      state.inventoryWarehouse = tab.dataset.warehouse;
      renderInventory();
    });

    byId('lowOnlyToggle').addEventListener('change', (event) => {
      state.lowOnly = event.target.checked;
      renderInventory();
    });

    byId('inventoryTabs').addEventListener('click', (event) => {
      const tab = event.target.closest('[data-inventory-tab]');
      if (tab) setInventoryTab(tab.dataset.inventoryTab);
    });
    byId('viewAllTransfersBtn').addEventListener('click', () => setInventoryTab('transfers'));
    byId('newTransferBtn').addEventListener('click', openTransferPanel);
    byId('confirmTransfer').addEventListener('click', createTransfer);
    byId('transferForm').addEventListener('submit', (event) => event.preventDefault());
    byId('requestSupplier').addEventListener('change', (event) => {
      state.requestSupplier = event.target.value;
      clearRequestSearch();
      renderRequestDraft();
    });
    byId('addRequestLine').addEventListener('click', addRequestLine);
    byId('requestProductSearch').addEventListener('input', () => {
      state.requestSearchIndex = 0;
      renderRequestSearchResults();
    });
    byId('requestProductSearch').addEventListener('focus', () => {
      if (byId('requestProductSearch').value.trim()) renderRequestSearchResults();
    });
    byId('requestProductSearch').addEventListener('keydown', handleRequestSearchKeydown);
    byId('requestProductResults').addEventListener('mousedown', (event) => event.preventDefault());
    byId('requestProductResults').addEventListener('click', (event) => {
      const result = event.target.closest('[data-request-product]');
      if (!result) return;
      const product = productById(result.dataset.requestProduct);
      if (!product) return;
      state.requestSearchIndex = Number(result.dataset.resultIndex) || 0;
      addProductToRequest(product, requestQuantity());
    });
    document.addEventListener('click', (event) => {
      if (!event.target.closest('.request-product-field')) hideRequestSearchResults();
    });
    byId('requestQty').addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        addRequestLine();
      }
    });
    byId('requestLines').addEventListener('input', (event) => {
      const input = event.target.closest('[data-request-qty]');
      if (!input) return;
      const line = state.requestDraft.find((item) => item.productId === input.dataset.requestQty);
      if (!line) return;
      line.qty = Math.max(0, Number.parseInt(input.value, 10) || 0);
      updateRequestTotals();
    });
    byId('requestLines').addEventListener('change', (event) => {
      const input = event.target.closest('[data-request-qty]');
      if (!input) return;
      const line = state.requestDraft.find((item) => item.productId === input.dataset.requestQty);
      const product = line ? productById(line.productId) : null;
      if (!line || !product) return;
      const available = stockFor(product, state.requestSupplier);
      line.qty = Math.min(available, Math.max(1, Number.parseInt(input.value, 10) || 1));
      renderRequestDraft();
    });
    byId('requestLines').addEventListener('click', (event) => {
      const remove = event.target.closest('[data-remove-request]');
      if (!remove) return;
      state.requestDraft = state.requestDraft.filter((line) => line.productId !== remove.dataset.removeRequest);
      renderRequestDraft();
    });
    byId('transferList').addEventListener('click', (event) => {
      const item = event.target.closest('[data-transfer-id]');
      if (item) openTransferDetail(item.dataset.transferId);
    });
    byId('transferTableBody').addEventListener('click', (event) => {
      const item = event.target.closest('[data-transfer-id]');
      if (item) openTransferDetail(item.dataset.transferId);
    });
    byId('transferFilter').addEventListener('click', (event) => {
      const button = event.target.closest('[data-transfer-filter]');
      if (!button) return;
      state.transferFilter = button.dataset.transferFilter;
      renderTransferTab(sortedTransfers());
    });
    byId('transferSearch').addEventListener('input', (event) => {
      state.transferSearch = event.target.value;
      renderTransferTab(sortedTransfers());
    });
    byId('fulfillTransferBtn').addEventListener('click', openFulfillTransfer);
    byId('receiveTransferBtn').addEventListener('click', openReceptionPanel);
    byId('confirmFulfillTransfer').addEventListener('click', confirmFulfillTransfer);
    byId('fulfillBody').addEventListener('input', (event) => {
      const input = event.target.closest('input[data-fulfill-product]');
      if (!input) return;
      const doc = transferById(state.selectedTransferId);
      if (!doc) return;
      const line = doc.lines.find((item) => item.productId === input.dataset.fulfillProduct);
      const product = line ? productById(line.productId) : null;
      if (!line || !product) return;
      const max = Math.max(0, Math.min(line.requested, stockFor(product, doc.supplier)));
      const qty = Math.max(0, Math.min(max, Number.parseInt(input.value, 10) || 0));
      state.fulfillDraft[line.productId] = qty;
      if (String(qty) !== input.value) input.value = String(qty);
      updateFulfillTotals();
    });
    byId('fulfillBody').addEventListener('click', (event) => {
      const button = event.target.closest('[data-fulfill-action]');
      if (!button || button.disabled) return;
      const stepper = button.closest('.fulfill-stepper');
      const input = stepper ? stepper.querySelector('input[data-fulfill-product]') : null;
      if (!input) return;
      const max = Math.max(0, Number.parseInt(input.max, 10) || 0);
      const current = Math.max(0, Number.parseInt(input.value, 10) || 0);
      const next = Math.max(0, Math.min(max, current + (button.dataset.fulfillAction === 'inc' ? 1 : -1)));
      if (next === current) return;
      input.value = String(next);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    byId('printTransferBtn').addEventListener('click', printTransferDocument);
    byId('receptionLines').addEventListener('input', (event) => {
      const input = event.target.closest('[data-reception-product]');
      if (!input) return;
      const doc = transferById(state.selectedTransferId);
      if (!doc) return;
      const line = doc.lines.find((item) => item.productId === input.dataset.receptionProduct);
      if (!line) return;
      const pending = Math.max(0, (line.shipped || 0) - transferReceivedFor(line.productId, doc));
      const qty = Math.max(0, Math.min(pending, Number.parseInt(input.value, 10) || 0));
      state.receptionDraft[line.productId] = qty;
      if (String(qty) !== input.value) input.value = String(qty);
      updateReceptionTotals();
    });
    byId('confirmReceptionGuide').addEventListener('click', confirmReceptionGuide);
    byId('exportInventoryBtn').addEventListener('click', exportInventory);

    byId('exportReportBtn').addEventListener('click', exportReport);
    byId('rangeBtn').addEventListener('click', () => {
      showToast('Periodo de demostración: últimos 14 días. Se actualiza con cada venta.');
    });
    byId('consolidatedBtn').addEventListener('click', () => {
      showToast('La consolidación requiere rol de administrador o auditor de grupo.', 'warn');
    });

    byId('invoiceBody').addEventListener('click', (event) => {
      const button = event.target.closest('[data-invoice]');
      if (!button) return;
      openInvoiceModal(button.dataset.invoice);
    });

    byId('globalInvoiceBtn').addEventListener('click', openGlobalInvoiceModal);
    byId('globalInvoiceCardBtn').addEventListener('click', openGlobalInvoiceModal);
    byId('confirmInvoice').addEventListener('click', confirmInvoice);
    byId('confirmGlobalInvoice').addEventListener('click', confirmGlobalInvoice);

    byId('receiveBtn').addEventListener('click', openReceiveModal);
    byId('confirmReceive').addEventListener('click', confirmReceive);
    byId('viewCfdiBtn').addEventListener('click', () => {
      showToast('CFDI 9F4C2A81 con Carta Porte. XML y PDF disponibles.');
    });
    byId('mappingBtn').addEventListener('click', () => {
      showToast('Mapeo completo: 24 de 24 productos entre ambas empresas.');
    });
    byId('newIntercompanyBtn').addEventListener('click', () => {
      showToast('La nueva operación requiere autorización de ambas empresas.', 'warn');
    });

    byId('userMenuBtn').addEventListener('click', openSessionModal);
    byId('userAvatar').addEventListener('click', openSessionModal);
    byId('topbarUserBtn').addEventListener('click', openSessionModal);
    byId('logoutBtn').addEventListener('click', requestLogout);

    window.addEventListener('resize', () => {
      if (window.innerWidth > 1180) {
        closeTicketDrawer();
        closePopovers();
      }
    });
  }

  function handleGlobalClick(event) {
    const closeTarget = event.target.closest('[data-close]');
    if (closeTarget) {
      const layer = closeTarget.closest('.modal-layer');
      if (layer) closeModal(layer.id);
    }

    const navButton = event.target.closest('.nav-item[data-view], .bottom-nav-item[data-view]');
    if (navButton && !event.target.closest('.modal-layer')) {
      switchView(navButton.dataset.view);
    }

    if (!event.target.closest('.status-wrap') && !event.target.closest('#syncDetailsBtn')) {
      closePopovers();
    }
  }

  function handleKeydown(event) {
    if (!state.session) return;

    if (event.key === 'Escape') {
      const openLayers = Array.from(document.querySelectorAll('.modal-layer.is-open'));
      if (openLayers.length) {
        closeModal(openLayers[openLayers.length - 1].id);
        return;
      }
      if (byId('ticketRail').classList.contains('is-open')) {
        closeTicketDrawer();
        return;
      }
      closePopovers();
    }

    if (event.key === 'F2') {
      event.preventDefault();
      openPayModal();
    }

    if (event.key === 'F1') {
      event.preventDefault();
      switchView('venta');
    }

    if (event.key === 'F3') {
      event.preventDefault();
      if (document.querySelector('.modal-layer.is-open')) return;
      if (state.view !== 'venta') switchView('venta');
      parkSale();
    }

    if (event.key === 'F4') {
      event.preventDefault();
      if (document.querySelector('.modal-layer.is-open')) return;
      if (state.view !== 'venta') switchView('venta');
      startNewSale();
    }

    if (event.key === '/' && !event.target.closest('input, textarea, select, [contenteditable="true"]')) {
      event.preventDefault();
      switchView('venta');
      byId('productSearch').focus();
    }
  }

  function switchView(view) {
    if (!VIEW_TITLES[view]) return;
    state.view = view;
    document.body.dataset.view = view;
    byId('viewTitle').textContent = VIEW_TITLES[view];

    document.querySelectorAll('.view').forEach((section) => {
      section.classList.toggle('is-active', section.id === 'view-' + view);
    });
    document.querySelectorAll('.nav-item[data-view], .bottom-nav-item[data-view]').forEach((item) => {
      item.classList.toggle('is-active', item.dataset.view === view);
    });

    closeTicketDrawer();
    closePopovers();
    byId('views').scrollTop = 0;

    if (view === 'turno') renderShift();
    if (view === 'inventario') renderInventory();
    if (view === 'devoluciones') {
      byId('returnNotFound').hidden = true;
      renderReturns();
    }
    if (view === 'pagos') renderPayments();
    if (view === 'reportes') renderReports();
    if (view === 'facturacion') renderInvoices();
    if (view === 'intercompany') renderIntercompany();
    if (view === 'venta') byId('productSearch').focus({ preventScroll: true });
  }

  function renderAll() {
    renderContext();
    renderConnection();
    renderFamilies();
    renderProducts();
    renderTicket();
    renderShift();
    renderInventory();
    renderReturns();
    renderPayments();
    renderReports();
    renderInvoices();
    renderIntercompany();
  }

  function renderContext() {
    const c = company();
    const shift = currentShift();
    const user = state.session;
    const info = branchInfo();
    byId('companyName').textContent = c.short;
    byId('companyRfc').textContent = c.rfc;
    byId('ctxBranch').textContent = info.label;
    byId('ctxRegister').textContent = info.register + ', turno ' + shift.number;
    byId('topbarCompany').textContent = c.short;
    byId('userName').textContent = user ? user.name : 'Sin sesión';
    byId('userAvatar').textContent = user ? user.initials : '—';
    byId('topbarUserInitials').textContent = user ? user.initials : '—';
    byId('userRole').textContent = user ? user.role + ', turno ' + shift.number : 'Sesión cerrada';
    byId('catalogCompany').textContent = c.short;
    byId('invCompany').textContent = c.short;
    byId('invoiceCompany').textContent = c.short;
    byId('reportCompany').textContent = c.short;
    byId('reportBranch').textContent = info.label;
    byId('returnCompany').textContent = c.short;
    byId('paymentCompany').textContent = c.short;
    byId('ticketMetaLeft').textContent = info.register + ', turno ' + shift.number;
    byId('ticketMetaRight').textContent = user ? user.name : info.cashier;
    byId('shiftTitle').textContent = shift.open ? 'Turno ' + shift.number : 'Turno ' + shift.number + ' cerrado';
    byId('xCompany').textContent = c.short;
    byId('xRfc').textContent = 'RFC ' + c.rfc;
    byId('xBranchRegister').textContent = info.label + ', ' + info.register;
    byId('xCashier').textContent = 'Turno ' + shift.number + ', ' + (user ? user.name : info.cashier);
    byId('promoTitle').textContent = c.promo.title;
    byId('promoText').textContent = c.promo.text;
    byId('closeShiftSub').textContent = 'Corte Z de ' + info.register + '. El cierre no se puede deshacer.';
    byId('ticketFolio').textContent = formatFolio();
  }

  function renderLoginContext() {
    const c = company();
    const shift = currentShift();
    const info = branchInfo();
    byId('loginTerminalLabel').textContent = info.register + ' · ' + info.short;
    byId('loginCompanyLabel').textContent = c.short;
    byId('loginContextLabel').textContent = info.label + ' · ' + info.register;
    byId('loginTicketShift').textContent = 'Turno ' + shift.number;
    byId('loginTicketState').textContent = shift.open ? 'Caja lista' : 'Turno cerrado';
    byId('loginTicketTime').textContent = shift.openedAt;
    byId('loginTicketBranch').textContent = info.short;
  }

  function renderFamilies() {
    const countByFamily = new Map();
    products().forEach((product) => {
      countByFamily.set(product.family, (countByFamily.get(product.family) || 0) + 1);
    });
    const families = ['Todas', ...Array.from(countByFamily.keys())];
    byId('familyBar').innerHTML = families.map((family) => {
      const count = family === 'Todas' ? products().length : countByFamily.get(family);
      const active = state.family === family ? ' is-active' : '';
      return '<button class="chip' + active + '" data-family="' + escapeHtml(family) + '">' +
        escapeHtml(family) + '<span class="chip-count">' + count + '</span></button>';
    }).join('');
  }

  function renderProducts() {
    const query = normalize(state.search);
    const visible = products().filter((product) => {
      const inFamily = state.family === 'Todas' || product.family === state.family;
      const matches = !query || normalize(product.name + ' ' + product.sku + ' ' + product.family).includes(query);
      return inFamily && matches;
    });

    byId('noProducts').hidden = visible.length > 0;
    byId('productGrid').innerHTML = visible.map((product) => {
      const stock = stockFor(product, activeBranch());
      const low = !product.service && stock <= product.min;
      const stockLabel = product.service ? 'Servicio' : (stock === 0 ? 'Agotado' : stock + ' en stock');
      const stockClass = product.service ? ' service' : (low ? ' low' : '');
      return '<button class="product-card" data-product="' + product.id + '" aria-label="Agregar ' + escapeHtml(product.name) + '">' +
        '<span class="product-visual">' +
          '<span class="stock-chip' + stockClass + '">' + escapeHtml(stockLabel) + '</span>' +
          '<svg class="product-icon" aria-hidden="true"><use href="#' + product.icon + '"/></svg>' +
        '</span>' +
        '<span class="product-body">' +
          '<span class="product-family">' + escapeHtml(product.family) + '</span>' +
          '<span class="product-name">' + escapeHtml(product.name) + '</span>' +
          '<span class="product-foot">' +
            '<span class="price">' + money(product.price) + '<small>IVA inc.</small></span>' +
            '<span class="add-btn" aria-hidden="true"><svg><use href="#i-plus"/></svg></span>' +
          '</span>' +
        '</span>' +
      '</button>';
    }).join('');
  }

  function stockShortageLabel(product, stock) {
    return product.name + ' en ' + branchInfo().label + ' (' + stock +
      (stock === 1 ? ' disponible' : ' disponibles') + ').';
  }

  function addProduct(productId) {
    const product = productById(productId);
    if (!product) return;
    const line = state.cart.find((entry) => entry.id === productId);
    const queued = line ? line.qty : 0;
    if (!product.service && queued >= stockFor(product, activeBranch())) {
      showToast('Stock insuficiente de ' + stockShortageLabel(product, stockFor(product, activeBranch())), 'warn');
      return;
    }
    if (line) {
      line.qty += 1;
    } else {
      state.cart.push({ id: productId, qty: 1 });
    }
    state.lastAddedId = productId;
    renderTicket();
  }

  function changeQuantity(productId, delta) {
    const line = state.cart.find((entry) => entry.id === productId);
    if (!line) return;
    if (delta > 0) {
      const product = productById(productId);
      if (product && !product.service && line.qty + delta > stockFor(product, activeBranch())) {
        showToast('Stock insuficiente de ' + stockShortageLabel(product, stockFor(product, activeBranch())), 'warn');
        return;
      }
    }
    line.qty += delta;
    if (line.qty <= 0) {
      removeFromCart(productId);
      return;
    }
    renderTicket();
  }

  function removeFromCart(productId) {
    state.cart = state.cart.filter((line) => line.id !== productId);
    renderTicket();
  }

  function renderTicket() {
    const c = company();
    const lines = cartLines();
    const total = lines.reduce((sum, line) => sum + line.product.price * line.qty, 0);
    const net = Math.round(total / 1.16);
    const tax = total - net;
    const addedId = state.lastAddedId;
    state.lastAddedId = null;

    byId('ticketFolio').textContent = formatFolio();
    byId('ticketMetaLeft').textContent = branchInfo().register + ', turno ' + currentShift().number;
    byId('ticketMetaRight').textContent = state.session ? state.session.name : c.cashier;

    if (state.customer) {
      const credit = state.customer.credit == null ? state.customer.terms : state.customer.terms + ', ' + money(state.customer.credit) + ' disp.';
      byId('ticketCustomerName').textContent = state.customer.name;
      byId('ticketCustomerMeta').textContent = (state.customer.rfc ? state.customer.rfc + ', ' : '') + credit;
    } else {
      byId('ticketCustomerName').textContent = 'Público en general';
      byId('ticketCustomerMeta').textContent = 'Sin RFC';
    }

    byId('ticketLines').hidden = lines.length === 0;
    byId('ticketEmpty').hidden = lines.length > 0;
    byId('ticketLines').innerHTML = lines.map((line) => {
      const p = line.product;
      return '<div class="ticket-line' + (p.id === addedId ? ' is-added' : '') + '">' +
        '<div class="ticket-line-top">' +
          '<span class="ticket-line-name">' + escapeHtml(p.name) + '</span>' +
          '<span class="ticket-line-amount">' + money(p.price * line.qty) + '</span>' +
        '</div>' +
        '<div class="ticket-line-meta">' +
          '<span class="ticket-unit">' + escapeHtml(p.sku) + '</span>' +
          '<span class="qty-stepper">' +
            '<button class="qty-btn" data-act="dec" data-pid="' + p.id + '" aria-label="Quitar una unidad"' + (line.qty <= 1 ? ' disabled' : '') + '><svg aria-hidden="true"><use href="#i-minus"/></svg></button>' +
            '<span class="qty-value">' + line.qty + '</span>' +
            '<button class="qty-btn" data-act="inc" data-pid="' + p.id + '" aria-label="Agregar una unidad"><svg aria-hidden="true"><use href="#i-plus"/></svg></button>' +
          '</span>' +
          '<span class="ticket-unit">' + money(p.price) + '</span>' +
          '<button class="ticket-remove" data-act="remove" data-pid="' + p.id + '" aria-label="Quitar del ticket"><svg aria-hidden="true"><use href="#i-trash"/></svg></button>' +
        '</div>' +
      '</div>';
    }).join('');

    byId('ticketSubtotal').textContent = money(net);
    byId('ticketTax').textContent = money(tax);
    byId('ticketTotal').textContent = money(total);
    byId('ticketToggleCount').textContent = String(cartCount());
    byId('ticketToggleTotal').textContent = money(total);
    byId('ticketToggle').classList.toggle('is-hidden', state.view !== 'venta');
    byId('pendingCount').textContent = String(pendingSaleCount());
    if (state.customer && state.customer.credit != null) {
      byId('ticketCustomerMeta').title = state.customer.terms;
    }
  }

  function renderConnection() {
    const pill = byId('connectionBtn');
    pill.classList.toggle('is-offline', !state.online);
    pill.classList.toggle('is-syncing', state.syncing);
    byId('connectionLabel').textContent = state.syncing ? 'Sincronizando' : (state.online ? 'En línea' : 'Sin conexión');
    byId('connectionText').textContent = !state.online
      ? 'La venta, el ticket y la caja siguen disponibles. La cola se envía al reconectar.'
      : (state.syncing
        ? 'Enviando las operaciones pendientes al servidor. No cierres la caja.'
        : 'Sincronizado. Puedes operar sin conexión y las ventas se envían al reconectar.');
    byId('outboxCount').textContent = state.pending + (state.pending === 1 ? ' operación en cola' : ' operaciones en cola');
    byId('offlineToggle').checked = !state.online;
    byId('syncNowBtn').disabled = !state.online || state.pending === 0 || state.syncing;
    byId('syncNowBtn').textContent = state.syncing ? 'Sincronizando…' : 'Sincronizar ahora';

    const dot = byId('sideDot');
    dot.classList.toggle('offline', !state.online && !state.syncing);
    dot.classList.toggle('syncing', state.syncing);
    byId('sideSyncLabel').textContent = state.syncing ? 'Sincronizando' : (state.online ? (state.pending ? 'Pendientes' : 'En línea') : 'Sin conexión');
    byId('sideSyncMeta').textContent = state.syncing
      ? 'Enviando operaciones'
      : (state.pending
        ? state.pending + (state.pending === 1 ? ' operación en cola' : ' operaciones en cola')
        : (state.online ? 'Todo sincronizado' : 'Opera y sincroniza después'));
    byId('stripSync').textContent = state.pending ? state.pending + ' pendientes de sincronizar' : 'Todo sincronizado';

    if (byId('invoiceModal').classList.contains('is-open')) updateInvoiceOnlineState();
    if (byId('globalInvoiceModal').classList.contains('is-open')) updateGlobalOnlineState();
    if (byId('paymentDetailModal').classList.contains('is-open')) renderPaymentDetail();
  }

  function renderShift() {
    const shift = currentShift();
    const c = company();
    const average = shift.tickets ? Math.round(shift.salesTotal / shift.tickets) : 0;
    const other = shift.cardSales + shift.transferSales;
    const creditSales = shift.creditSales || 0;
    const mixTotal = shift.cashSales + shift.cardSales + shift.transferSales + creditSales;

    byId('statShiftSales').textContent = money(shift.salesTotal);
    byId('statShiftTickets').textContent = shift.tickets + ' tickets';
    byId('statShiftAvg').textContent = money(average);
    byId('statCashSales').textContent = money(shift.cashSales);
    byId('statOtherSales').textContent = money(other);
    byId('statOtherMeta').textContent = creditSales
      ? 'Tarjeta y transferencia. Crédito ' + money(creditSales)
      : 'Tarjeta y transferencia';
    byId('mixTotal').textContent = money(mixTotal);
    byId('mixCash').textContent = money(shift.cashSales);
    byId('mixCard').textContent = money(shift.cardSales);
    byId('mixTransfer').textContent = money(shift.transferSales);
    byId('mixCredit').textContent = money(creditSales);
    byId('mixCreditRow').hidden = creditSales === 0;
    byId('mixCashBar').style.width = (mixTotal ? (shift.cashSales / mixTotal) * 100 : 0) + '%';
    byId('mixCardBar').style.width = (mixTotal ? (shift.cardSales / mixTotal) * 100 : 0) + '%';
    byId('mixTransferBar').style.width = (mixTotal ? (shift.transferSales / mixTotal) * 100 : 0) + '%';
    byId('mixCreditBar').style.width = (mixTotal ? (creditSales / mixTotal) * 100 : 0) + '%';

    const pending = pendingSaleCount();
    byId('draftCount').textContent = pending + (pending === 1 ? ' ticket en borrador' : ' tickets en borrador');
    const pendingTag = byId('shiftPendingTag');
    pendingTag.hidden = pending === 0;
    pendingTag.innerHTML = pending
      ? '<svg aria-hidden="true"><use href="#i-clock"/></svg><span>Ventas pendientes</span><b class="pending-strip-count">' + pending + '</b>'
      : '';

    byId('movementSalesMeta').textContent = shift.tickets + ' ventas del turno';
    byId('movementSalesAmount').textContent = '+ ' + money(shift.cashSales);
    const cashRefunds = shift.cashRefunds || 0;
    byId('shiftRefundMovement').hidden = cashRefunds === 0;
    byId('movementRefundMeta').textContent = cashRefunds ? 'Reembolsos autorizados en efectivo' : 'Sin devoluciones en efectivo';
    byId('movementRefundAmount').textContent = '− ' + money(cashRefunds);

    byId('shiftTitle').textContent = shift.open ? 'Turno ' + shift.number : 'Turno ' + shift.number + ' cerrado';
    byId('shiftSub').textContent = shift.open
      ? branchInfo().label + ', ' + branchInfo().register + '. Abierto hoy a las ' + shift.openedAt + '.'
      : 'Corte Z emitido. Abre un turno para volver a cobrar.';
    byId('closeShiftBtn').textContent = shift.open ? 'Cerrar turno' : 'Abrir turno';
    byId('corteXBtn').disabled = !shift.open;
    byId('managerToggle').checked = state.managerView;
    byId('clearCountBtn').disabled = !shift.open;

    const statusTag = document.querySelector('#view-turno .status-strip .tag');
    if (statusTag) {
      statusTag.className = 'tag ' + (shift.open ? 'ok' : 'muted');
      statusTag.innerHTML = '<span class="mini-dot"></span>' + (shift.open ? 'Turno abierto' : 'Turno cerrado');
    }

    byId('countTableBody').innerHTML = DENOMS.map((denom, index) => {
      const count = Number(shift.counts[index]) || 0;
      return '<tr>' +
        '<td class="denom">' + denom.label + '</td>' +
        '<td class="num"><input class="count-input" data-index="' + index + '" type="number" min="0" step="1" value="' + (count || '') + '" placeholder="0" aria-label="Piezas de ' + denom.label + '"' + (shift.open ? '' : ' disabled') + '></td>' +
        '<td class="num amount">' + money(denom.value * count) + '</td>' +
      '</tr>';
    }).join('');

    updateCountSummary();
  }

  function updateCountSummary() {
    const shift = currentShift();
    const counted = shift.counts.reduce((sum, count, index) => sum + (Number(count) || 0) * DENOMS[index].value, 0);
    const expected = expectedCash();
    const difference = counted - expected;
    const masked = !state.managerView;

    byId('countedTotal').textContent = money(counted);
    byId('expectedTotal').textContent = masked ? '•••••' : money(expected);
    byId('differenceTotal').textContent = masked ? '•••••' : money(difference);
    byId('expectedTotal').classList.toggle('masked', masked);
    byId('differenceTotal').classList.toggle('masked', masked);
    byId('differenceTotal').classList.toggle('is-diff', !masked && difference !== 0);
    byId('differenceTotal').classList.toggle('is-ok', !masked && difference === 0);

    byId('closeSales').textContent = money(shift.salesTotal);
    byId('closeCounted').textContent = money(counted);
    byId('closeDiff').textContent = money(difference);
    byId('closeDiff').classList.toggle('is-diff', difference !== 0);
    byId('closeWarning').hidden = difference === 0;
    byId('closeWarningText').textContent = difference > 0
      ? 'Sobran ' + money(Math.abs(difference)) + ' en caja. Se requiere autorización de gerente.'
      : 'Faltan ' + money(Math.abs(difference)) + ' en caja. Se requiere autorización de gerente.';
  }

  function clearCount() {
    const shift = currentShift();
    shift.counts = DENOMS.map(() => 0);
    document.querySelectorAll('#countTableBody .count-input').forEach((input) => {
      input.value = '';
    });
    document.querySelectorAll('#countTableBody .amount').forEach((cell) => {
      cell.textContent = money(0);
    });
    updateCountSummary();
  }

  function renderInventory() {
    const c = company();
    const totals = { principal: 0, alterno: 0, transito: 0 };
    products().forEach((product) => {
      if (product.service) return;
      totals.principal += product.stock;
      totals.alterno += product.stockAlt;
      totals.transito += product.transit;
    });

    byId('whPrincipalName').textContent = c.warehouseShort;
    byId('whAlternoName').textContent = c.warehouseAltShort;
    byId('whPrincipalCount').textContent = totals.principal + ' pzas';
    byId('whAlternoCount').textContent = totals.alterno + ' pzas';
    byId('invTableTitle').textContent = 'Almacén ' + (state.inventoryWarehouse === 'principal' ? c.warehouseShort : state.inventoryWarehouse === 'alterno' ? c.warehouseAltShort : 'en tránsito');
    document.querySelectorAll('#warehouseBar .warehouse-tab').forEach((tab) => {
      tab.classList.toggle('is-active', tab.dataset.warehouse === state.inventoryWarehouse);
    });
    byId('lowOnlyToggle').checked = state.lowOnly;

    const rows = products().filter((product) => !product.service).map((product) => {
      const stock = stockFor(product, state.inventoryWarehouse);
      return { product, stock, low: stock <= product.min, cost: costOf(product) };
    }).filter((row) => !state.lowOnly || row.low);

    byId('inventoryBody').innerHTML = rows.map((row) => {
      const status = state.inventoryWarehouse === 'transito'
        ? '<span class="tag info">En tránsito</span>'
        : (row.low ? '<span class="tag warn">Bajo mínimo</span>' : '<span class="tag ok">Disponible</span>');
      return '<tr>' +
        '<td><span class="cell-title">' + escapeHtml(row.product.name) + '</span><span class="cell-sub">' + escapeHtml(row.product.family) + '</span></td>' +
        '<td class="mono-cell">' + escapeHtml(row.product.sku) + '</td>' +
        '<td class="num stock-cell' + (row.low ? ' low' : '') + '">' + row.stock + '</td>' +
        '<td class="num">' + row.product.min + '</td>' +
        '<td class="num">' + money(row.cost) + '</td>' +
        '<td>' + status + '</td>' +
      '</tr>';
    }).join('');

    const units = rows.reduce((sum, row) => sum + row.stock, 0);
    const value = rows.reduce((sum, row) => sum + row.stock * row.cost, 0);
    const lowCount = products().filter((product) => !product.service && stockFor(product, activeBranch()) <= product.min).length;
    byId('invUnits').textContent = units.toLocaleString('es-MX');
    byId('invLow').textContent = String(state.inventoryWarehouse === 'transito' ? 0 : products().filter((product) => !product.service && stockFor(product, state.inventoryWarehouse) <= product.min).length);
    byId('invValue').textContent = money(value);
    byId('navLowStock').textContent = String(lowCount);
    byId('navLowStock').hidden = lowCount === 0;

    document.querySelectorAll('#inventoryTabs .subtab').forEach((tab) => {
      const active = tab.dataset.inventoryTab === state.inventoryTab;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    });
    byId('inventoryStockPane').hidden = state.inventoryTab !== 'stock';
    byId('inventoryTransferPane').hidden = state.inventoryTab !== 'transfers';

    const docs = sortedTransfers();
    const taskCount = docs.filter((doc) => canFulfillTransfer(doc) || canReceiveTransfer(doc)).length;
    byId('transferTabCount').textContent = String(taskCount);
    renderTransferList(docs);
    renderTransferTab(docs);
  }

  function setInventoryTab(tab) {
    if (tab !== 'stock' && tab !== 'transfers') return;
    state.inventoryTab = tab;
    renderInventory();
  }

  function renderTransferList(docs) {
    const list = byId('transferList');
    if (!docs.length) {
      list.innerHTML = '<div class="transfer-list-empty"><span>Sin pedidos registrados</span><small>Crea el primero con “Nuevo pedido”.</small></div>';
      return;
    }
    list.innerHTML = docs.slice(0, 3).map((doc) => {
      const meta = transferStatusMeta(doc);
      const totals = transferTotals(doc);
      const progress = totals.shipped ? Math.min(100, Math.round((totals.received / totals.shipped) * 100)) : 0;
      const detail = !doc.transferGuide
        ? totals.requested + ' piezas solicitadas'
        : totals.pending
          ? totals.received + ' de ' + totals.shipped + ' recibidas · ' + totals.pending + ' pendientes'
          : totals.shipped + ' piezas recibidas';
      return '<button class="transfer-item transfer-item-btn" type="button" data-transfer-id="' + escapeHtml(doc.id) + '" aria-label="Abrir ' + escapeHtml(doc.id) + '">' +
        '<span class="transfer-top"><strong>' + escapeHtml(doc.id) + '</strong><span class="tag ' + meta.className + '">' + meta.label + '</span></span>' +
        '<span class="transfer-route">' + escapeHtml(warehouseShortName(doc.supplier)) + ' <svg aria-hidden="true"><use href="#i-transfer"/></svg> ' + escapeHtml(warehouseShortName(doc.requester)) + '</span>' +
        '<span class="progress-track"><span style="width:' + progress + '%"></span></span>' +
        '<span class="transfer-route">' + escapeHtml(detail) + '</span>' +
      '</button>';
    }).join('');
  }

  function transferMatchesQuery(doc, query) {
    if (!query) return true;
    const codes = [doc.id, doc.transferGuide ? doc.transferGuide.id : '']
      .concat((doc.receptionGuides || []).map((guide) => guide.id))
      .join(' ');
    const productText = doc.lines.map((line) => {
      const product = productById(line.productId);
      return product ? product.name + ' ' + product.sku : '';
    }).join(' ');
    return normalize([
      codes, doc.note || '', productText,
      warehouseShortName(doc.requester), warehouseShortName(doc.supplier),
      doc.requestedBy || ''
    ].join(' ')).includes(query);
  }

  function renderTransferTab(docs) {
    const open = docs.filter((doc) => transferStatus(doc) !== 'recibida');
    const toShip = docs.filter((doc) => canFulfillTransfer(doc));
    const toShipPieces = toShip.reduce((sum, doc) => sum + transferTotals(doc).requested, 0);
    const pendingDocs = docs.filter((doc) => canReceiveTransfer(doc) && transferTotals(doc).pending > 0);
    const pendingPieces = pendingDocs.reduce((sum, doc) => sum + transferTotals(doc).pending, 0);
    const completed = docs.filter((doc) => transferStatus(doc) === 'recibida');

    byId('transferBranchSub').textContent = 'Tareas de ' + branchInfo().label + ' · ' + branchInfo().register + '.';
    byId('transferOpenCount').textContent = String(open.length);
    byId('transferOpenMeta').textContent = open.length
      ? open.length + (open.length === 1 ? ' pedido en proceso' : ' pedidos en proceso')
      : 'sin pedidos activos';
    byId('transferToShipPieces').textContent = String(toShipPieces);
    byId('transferToShipMeta').textContent = toShipPieces
      ? toShip.length + (toShip.length === 1 ? ' pedido esperando guía' : ' pedidos esperando guía')
      : 'todo surtido';
    byId('transferPendingPieces').textContent = String(pendingPieces);
    byId('transferPendingMeta').textContent = pendingDocs.length
      ? pendingDocs.length + (pendingDocs.length === 1 ? ' documento con pendiente' : ' documentos con pendiente')
      : 'recepción al día';
    byId('transferCompletedCount').textContent = String(completed.length);
    byId('transferCompletedMeta').textContent = completed.length
      ? 'de ' + docs.length + ' documentos'
      : 'sin documentos cerrados';

    document.querySelectorAll('#transferFilter [data-transfer-filter]').forEach((button) => {
      button.classList.toggle('is-active', button.dataset.transferFilter === state.transferFilter);
    });
    const search = byId('transferSearch');
    if (document.activeElement !== search) search.value = state.transferSearch;

    const query = normalize(state.transferSearch.trim());
    const filtered = docs.filter((doc) => {
      const status = transferStatus(doc);
      const matchesFilter = state.transferFilter === 'all' || status === state.transferFilter;
      return matchesFilter && transferMatchesQuery(doc, query);
    });

    const filteredPending = filtered.reduce((sum, doc) => sum + transferTotals(doc).pending, 0);
    const body = byId('transferTableBody');
    body.innerHTML = filtered.map((doc) => {
      const meta = transferStatusMeta(doc);
      const totals = transferTotals(doc);
      const guideCodes = [doc.transferGuide ? doc.transferGuide.id : '']
        .concat((doc.receptionGuides || []).map((guide) => guide.id))
        .filter(Boolean);
      const routeTitle = warehouseBodegaLabel(doc.supplier) + ' a ' + warehouseBodegaLabel(doc.requester);
      const pieces = doc.transferGuide
        ? totals.received + ' / ' + totals.shipped
        : totals.requested + ' por surtir';
      return '<tr data-transfer-id="' + escapeHtml(doc.id) + '">' +
        '<td><button class="doc-link" type="button" data-transfer-id="' + escapeHtml(doc.id) + '">' + escapeHtml(doc.id) + '</button>' +
          '<span class="cell-sub">' + (guideCodes.length ? escapeHtml(guideCodes.join(' · ')) : 'Guía de traslado pendiente') + '</span></td>' +
        '<td title="' + escapeHtml(routeTitle) + '"><span class="route-inline">' + escapeHtml(warehouseShortName(doc.supplier)) + ' <svg aria-hidden="true"><use href="#i-transfer"/></svg> ' + escapeHtml(warehouseShortName(doc.requester)) + '</span>' +
          '<span class="cell-sub">Solicitó ' + escapeHtml(doc.requestedBy || warehouseShortName(doc.requester)) + '</span></td>' +
        '<td class="num">' + doc.lines.length + '</td>' +
        '<td class="num doc-pieces">' + pieces + (totals.pending ? '<span class="cell-sub">' + totals.pending + ' pendientes</span>' : '') + '</td>' +
        '<td><span class="tag ' + meta.className + '">' + meta.label + '</span></td>' +
        '<td class="doc-date">' + escapeHtml(transferDateLabel(transferLastActivity(doc))) + '</td>' +
        '<td class="num"><button class="icon-btn doc-open-btn" type="button" data-transfer-id="' + escapeHtml(doc.id) + '" aria-label="Abrir ' + escapeHtml(doc.id) + '"><svg aria-hidden="true"><use href="#i-chevron-right"/></svg></button></td>' +
      '</tr>';
    }).join('');
    byId('transferEmpty').hidden = filtered.length > 0;
    byId('transferDocsSummary').textContent = docs.length
      ? filtered.length + ' de ' + docs.length + ' documentos' + (filteredPending ? ' · ' + filteredPending + ' piezas pendientes' : '')
      : 'Sin documentos registrados';
  }

  function daysRange() {
    const days = [];
    const today = new Date();
    for (let i = 13; i >= 0; i -= 1) {
      const day = new Date(today);
      day.setDate(today.getDate() - i);
      days.push(day);
    }
    return days;
  }

  function renderReports() {
    const report = currentReport();
    report.chart[report.chart.length - 1] = report.daySales;
    const average = report.tickets ? Math.round(report.daySales / report.tickets) : 0;
    const tax = report.daySales - Math.round(report.daySales / 1.16);
    byId('reportDaySales').textContent = money(report.daySales);
    byId('reportTickets').textContent = String(report.tickets);
    byId('reportAvg').textContent = money(average);
    byId('reportTax').textContent = money(tax);

    const payments = [
      { label: 'Efectivo', value: report.payments.cash, color: '#1E5631' },
      { label: 'Tarjeta', value: report.payments.card, color: '#7D9E72' },
      { label: 'Transferencia', value: report.payments.transfer, color: '#AFC09F' }
    ];
    if (report.payments.credit) {
      payments.push({ label: 'Crédito', value: report.payments.credit, color: '#B97A12' });
    }
    const paymentTotal = payments.reduce((sum, item) => sum + item.value, 0);
    byId('reportMixBar').innerHTML = payments.map((item) => {
      const width = paymentTotal ? (item.value / paymentTotal) * 100 : 0;
      return '<span style="width:' + width + '%;background:' + item.color + '"></span>';
    }).join('');
    byId('reportMixRows').innerHTML = payments.map((item) => {
      const share = paymentTotal ? Math.round((item.value / paymentTotal) * 100) : 0;
      return '<div class="mix-list-row"><span class="mix-swatch" style="background:' + item.color + '"></span>' +
        item.label + ' <strong>' + share + '%, ' + money(item.value) + '</strong></div>';
    }).join('');

    byId('topProducts').innerHTML = report.top.map((item, index) => {
      return '<li><span class="rank-num">' + String(index + 1).padStart(2, '0') + '</span>' +
        '<span class="rank-name">' + escapeHtml(item.name) + '<span>' + item.units + ' piezas</span></span>' +
        '<span class="rank-value">' + money(item.revenue) + '</span></li>';
    }).join('');

    const low = products().filter((product) => !product.service && stockFor(product, activeBranch()) <= product.min);
    byId('reportAlerts').innerHTML = low.length ? low.map((product) => {
      return '<li><span class="tag warn">Bajo mínimo</span><strong>' + escapeHtml(product.name) + '</strong><b>' + stockFor(product, activeBranch()) + ' / ' + product.min + '</b></li>';
    }).join('') : '<li><span class="tag ok">Sin alertas</span><strong>Todo el stock está sobre el mínimo.</strong></li>';

    renderChart();
  }

  function renderChart() {
    const chart = currentReport().chart;
    const days = daysRange();
    const width = 760;
    const height = 260;
    const left = 48;
    const right = 12;
    const top = 16;
    const bottom = 28;
    const plotWidth = width - left - right;
    const plotHeight = height - top - bottom;
    const maxValue = Math.max(...chart, 1);
    const niceMax = Math.ceil(maxValue / 500000) * 500000 || 500000;
    const band = plotWidth / chart.length;
    const barWidth = Math.min(24, band * 0.52);

    let grid = '';
    for (let i = 0; i <= 4; i += 1) {
      const value = (niceMax / 4) * i;
      const y = top + plotHeight - (plotHeight * i) / 4;
      grid += '<line x1="' + left + '" x2="' + (width - right) + '" y1="' + y + '" y2="' + y + '" stroke="#E4EBE0" stroke-dasharray="' + (i === 0 ? '0' : '3 4') + '"/>';
      grid += '<text x="' + (left - 8) + '" y="' + (y + 3) + '" text-anchor="end" font-size="8.5" fill="#7C8A7F" font-family="Archivo, sans-serif">' + compactMoney(value) + '</text>';
    }

    const previous = chart.slice(0, -1);
    const average = Math.round(previous.reduce((sum, value) => sum + value, 0) / previous.length);
    const averageY = top + plotHeight - (average / niceMax) * plotHeight;
    let bars = '';
    chart.forEach((value, index) => {
      const x = left + band * index + band / 2;
      const barHeight = Math.max(1, (value / niceMax) * plotHeight);
      const y = top + plotHeight - barHeight;
      const isToday = index === chart.length - 1;
      const day = days[index];
      const label = day.getDate();
      const tooltip = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' }).format(day) + ': ' + money(value);
      bars += '<rect x="' + (x - barWidth / 2) + '" y="' + y + '" width="' + barWidth + '" height="' + barHeight + '" rx="2" fill="' + (isToday ? '#1E5631' : '#C6D3BB') + '" tabindex="0"><title>' + tooltip + '</title></rect>';
      bars += '<text x="' + x + '" y="' + (height - 8) + '" text-anchor="middle" font-size="8.5" font-family="Archivo, sans-serif" fill="' + (isToday ? '#1E5631' : '#7C8A7F') + '" font-weight="' + (isToday ? '600' : '400') + '">' + label + '</text>';
    });

    const averageLine = '<line x1="' + left + '" x2="' + (width - right) + '" y1="' + averageY + '" y2="' + averageY + '" stroke="#A77624" stroke-width="1.2" stroke-dasharray="4 4"/>';

    byId('avgLegend').textContent = 'Promedio ' + compactMoney(average);
    byId('salesChart').innerHTML = grid + bars + averageLine;
  }

  function renderInvoices() {
    const c = company();
    const info = branchInfo();
    const invoices = state.invoices[branchKey()] || [];
    const issued = state.globalIssued[branchKey()];
    const global = currentGlobalInvoice();

    byId('invoiceBody').innerHTML = invoices.map((invoice) => {
      const tagClass = { Pendiente: 'muted', Global: 'info', Facturado: 'ok', Cancelado: 'danger' }[invoice.status] || 'muted';
      const action = invoice.status === 'Pendiente'
        ? '<button class="invoice-action" data-invoice="' + invoice.id + '">Facturar</button>'
        : '<span class="cell-sub">' + (invoice.status === 'Facturado' ? 'Timbrado' : (invoice.status === 'Global' ? 'En global' : 'Sin acción')) + '</span>';
      return '<tr>' +
        '<td><strong>' + invoice.id + '</strong></td>' +
        '<td>' + invoice.time + '</td>' +
        '<td>' + escapeHtml(invoice.customer) + (invoice.rfc ? '<span class="cell-sub">' + invoice.rfc + '</span>' : '') + '</td>' +
        '<td class="num">' + money(invoice.total) + '</td>' +
        '<td><span class="tag ' + tagClass + '">' + invoice.status + '</span></td>' +
        '<td>' + action + '</td>' +
      '</tr>';
    }).join('');

    byId('invoiceEligibleTag').textContent = issued
      ? 'Factura global emitida'
      : global.tickets + ' elegibles para global';
    byId('globalAmount').textContent = money(global.amount);
    byId('globalCardTickets').textContent = String(global.tickets);
    byId('fiscalSeriesLabel').textContent = 'Serie ' + c.invoiceSerie;
    byId('fiscalSeriesNext').textContent = 'Siguiente folio ' + c.invoiceNextFolio;
    byId('globalModalSub').textContent = c.short + ', ' + info.label;
    byId('globalModalAmount').textContent = money(global.amount);
    byId('globalModalTickets').textContent = global.tickets + ' de ' + global.tickets + ' elegibles';
    byId('globalModalFolio').textContent = c.invoiceSerie + '-' + String(c.invoiceNextFolio).padStart(5, '0');

    const pageButton = byId('globalInvoiceBtn');
    const cardButton = byId('globalInvoiceCardBtn');
    if (issued) {
      pageButton.innerHTML = 'Global emitida';
      pageButton.disabled = true;
      cardButton.textContent = 'Factura global emitida';
      cardButton.disabled = true;
    } else {
      pageButton.innerHTML = '<svg aria-hidden="true"><use href="#i-invoice"/></svg>Factura global';
      pageButton.disabled = false;
      cardButton.textContent = 'Revisar y emitir';
      cardButton.disabled = false;
    }
    byId('globalOfflineNote').hidden = state.online;
    byId('confirmGlobalInvoice').disabled = !state.online || Boolean(issued);
  }

  function renderIntercompany() {
    const steps = Array.from(byId('operationFlow').children);
    steps.forEach((step) => step.classList.remove('done', 'current'));
    if (state.intercompanyReceived) {
      steps.slice(0, 4).forEach((step) => step.classList.add('done'));
      steps[4].classList.add('current');
      steps[2].querySelector('span:not(.flow-dot)').textContent = '24 de 24 piezas recibidas';
      steps[3].querySelector('strong').textContent = 'Recepción cerrada';
      steps[3].querySelector('span:not(.flow-dot)').textContent = 'Sin rechazo parcial';
      steps[4].querySelector('strong').textContent = 'Cierre pendiente';
      steps[4].querySelector('span:not(.flow-dot)').textContent = 'Pago por tesorería';
      byId('receiveBtn').disabled = true;
      byId('receiveBtn').textContent = 'Recepción registrada';
      byId('opTransit').textContent = '0 piezas';
    } else {
      steps[0].classList.add('done');
      steps[1].classList.add('done');
      steps[2].classList.add('current');
      steps[2].querySelector('span:not(.flow-dot)').textContent = '18 de 24 piezas surtidas';
      steps[3].querySelector('strong').textContent = 'Recepción';
      steps[3].querySelector('span:not(.flow-dot)').textContent = 'Recepción parcial permitida';
      steps[4].querySelector('strong').textContent = 'Cierre';
      steps[4].querySelector('span:not(.flow-dot)').textContent = 'Pago por tesorería, no por caja';
      byId('receiveBtn').disabled = false;
      byId('receiveBtn').textContent = 'Recibir mercancía';
      byId('opTransit').textContent = '18 piezas';
    }
  }

  function customerContextCopy(context) {
    if (context === 'layaway') {
      return {
        title: 'Cliente del apartado',
        sub: 'El apartado requiere un cliente identificado y un teléfono de contacto.',
        note: 'Registra al cliente o elige uno existente para continuar con el apartado.'
      };
    }
    if (context === 'credit') {
      return {
        title: 'Cliente del crédito',
        sub: 'Selecciona o registra al cliente que recibirá el cargo a crédito.',
        note: 'Solo los clientes con línea de crédito activa pueden cerrar una venta a crédito.'
      };
    }
    return {
      title: 'Cliente de la venta',
      sub: 'El cliente y su crédito pertenecen a la empresa activa.',
      note: 'Selecciona un cliente existente o registra uno nuevo.'
    };
  }

  function openCustomerModal(context) {
    state.customerModalContext = context || 'sale';
    const copy = customerContextCopy(state.customerModalContext);
    byId('customerTitle').textContent = copy.title;
    byId('customerSub').textContent = copy.sub;
    byId('customerPickerNote').textContent = copy.note;
    hideCustomerForm();
    byId('customerSearch').value = '';
    renderCustomers();
    openModal('customerModal', 'customerSearch');
  }

  function selectCustomer(customer) {
    if (!customer) return;
    if (customer.id === 'public' && state.customerModalContext !== 'sale') {
      showToast(state.customerModalContext === 'layaway'
        ? 'El apartado requiere un cliente identificado, no público en general.'
        : 'Selecciona un cliente con línea de crédito.', 'warn');
      return;
    }
    state.customer = customer.id === 'public' ? null : customer;
    const context = state.customerModalContext;
    closeModal('customerModal');
    renderTicket();
    if (context === 'layaway' && state.customer) {
      showToast('Cliente del apartado: ' + state.customer.name + '.');
      openLayawayModal();
      return;
    }
    if (context === 'credit' && state.customer) {
      handleCredit();
      return;
    }
    showToast(state.customer ? 'Cliente asignado: ' + state.customer.name : 'Venta a público en general.');
  }

  function renderCustomers() {
    const query = normalize(byId('customerSearch').value || '');
    const customers = company().customers.filter((customer) => {
      if (!query) return true;
      return normalize(customer.name + ' ' + customer.rfc + ' ' + (customer.phone || '')).includes(query);
    });

    byId('customerList').innerHTML = customers.map((customer) => {
      const selected = (customer.id === 'public' && !state.customer) || (state.customer && state.customer.id === customer.id);
      const initials = customer.id === 'public' ? 'PG' : customer.name.split(' ').slice(0, 2).map((part) => part[0]).join('');
      const credit = customer.credit == null
        ? customer.terms
        : customer.terms + '<br>' + money(customer.credit) + ' disponibles';
      return '<button class="customer-item' + (selected ? ' is-selected' : '') + '" data-customer="' + customer.id + '">' +
        '<span class="customer-avatar">' + escapeHtml(initials) + '</span>' +
        '<div><strong>' + escapeHtml(customer.name) + '</strong><span>' + (customer.rfc ? customer.rfc : 'Sin RFC') + (customer.phone ? '  ' + escapeHtml(customer.phone) : '') + '</span></div>' +
        '<span class="customer-credit">' + credit + '</span>' +
      '</button>';
    }).join('') || '<p class="empty-line">Sin clientes que coincidan con la búsqueda.</p>';
  }

  function showCustomerForm() {
    const copy = customerContextCopy(state.customerModalContext);
    byId('customerTitle').textContent = 'Nuevo cliente';
    byId('customerSub').textContent = copy.sub;
    byId('customerPicker').hidden = true;
    byId('customerForm').hidden = false;
    ['newCustomerName', 'newCustomerRfc', 'newCustomerPhone', 'newCustomerEmail', 'newCustomerAddress'].forEach((id) => {
      byId(id).value = '';
    });
    byId('newCustomerName').focus();
  }

  function hideCustomerForm() {
    byId('customerForm').hidden = true;
    byId('customerPicker').hidden = false;
    const copy = customerContextCopy(state.customerModalContext);
    byId('customerTitle').textContent = copy.title;
    byId('customerSub').textContent = copy.sub;
  }

  function saveNewCustomer() {
    const name = byId('newCustomerName').value.trim();
    const rfc = byId('newCustomerRfc').value.trim().toUpperCase();
    const phone = byId('newCustomerPhone').value.trim();
    const email = byId('newCustomerEmail').value.trim();
    const address = byId('newCustomerAddress').value.trim();

    if (!name) {
      showToast('Captura el nombre o razón social del cliente.', 'warn');
      byId('newCustomerName').focus();
      return;
    }
    if (!phone) {
      showToast('Captura un teléfono de contacto para el cliente.', 'warn');
      byId('newCustomerPhone').focus();
      return;
    }
    if (rfc && rfc.length < 12) {
      showToast('El RFC debe tener 12 o 13 caracteres.', 'warn');
      byId('newCustomerRfc').focus();
      return;
    }
    if (rfc && company().customers.some((customer) => customer.rfc === rfc)) {
      showToast('Ya existe un cliente con ese RFC en la empresa activa.', 'warn');
      return;
    }
    if (email && !email.includes('@')) {
      showToast('El correo del cliente no es válido.', 'warn');
      byId('newCustomerEmail').focus();
      return;
    }

    const customer = {
      id: 'c' + Date.now(),
      name,
      rfc,
      phone,
      email,
      address,
      credit: null,
      terms: 'Sin crédito'
    };
    company().customers.push(customer);
    state.customer = customer;
    renderCustomers();
    selectCustomer(customer);
  }

  function openCompanyModal() {
    resetCompanyModal();
    byId('companyList').innerHTML = Object.values(COMPANIES).map((entry) => {
      const current = entry.id === state.companyId;
      return '<button class="company-option' + (current ? ' is-current' : '') + '" data-company="' + entry.id + '">' +
        '<span class="company-mark"><svg aria-hidden="true"><use href="#i-building"/></svg></span>' +
        '<div><strong>' + escapeHtml(entry.short) + '</strong><span>' + entry.rfc + '</span><span>' + entry.branch + ', ' + entry.register + '</span></div>' +
        (current ? '<span class="tag ok">Activa</span>' : '<svg class="chev" aria-hidden="true"><use href="#i-chevron-right"/></svg>') +
      '</button>';
    }).join('');
    openModal('companyModal');
  }

  function resetCompanyModal() {
    state.companyTarget = null;
    byId('companyList').hidden = false;
    byId('companyConfirm').hidden = true;
  }

  function confirmCompanySwitch() {
    if (!state.companyTarget) return;
    if (pendingSaleCount()) {
      showToast('Resuelve o elimina las ventas pendientes antes de cambiar de empresa.', 'warn');
      return;
    }
    if (!state.online) {
      showToast('Conéctate y sincroniza la cola antes de cambiar de empresa.', 'warn');
      return;
    }
    const previous = state.companyId;
    const target = state.companyTarget;
    const previousShift = state.shifts[branchKey(previous)];
    if (previousShift && previousShift.open) previousShift.open = false;
    state.pending = 0;
    state.companyId = target;
    state.companyTarget = null;
    state.cart = [];
    state.customer = null;
    state.search = '';
    state.family = 'Todas';
    state.inventoryWarehouse = activeBranch();
    state.lowOnly = false;
    state.inventoryTab = 'stock';
    state.transferFilter = 'all';
    state.transferSearch = '';
    state.selectedTransferId = null;
    state.requestSupplier = null;
    state.requestDraft = [];
    state.requestSearchIndex = 0;
    state.fulfillDraft = {};
    state.receptionDraft = {};
    state.managerView = false;
    state.customerModalContext = 'sale';
    state.returnSaleId = null;
    state.returnQty = [];
    state.returnResolution = 'refund';
    state.returnSuccess = null;
    state.paymentTarget = null;
    state.paymentDraft = null;
    state.paymentDetailId = null;
    state.paymentFilter = 'all';
    state.paymentSearch = '';
    resetExchangeSelection();
    byId('productSearch').value = '';
    if (byId('returnSearch')) byId('returnSearch').value = '';
    closeModal('companyModal');
    resetCompanyModal();
    renderAll();
    switchView('venta');
    showToast('Ahora en ' + company().short + ', ' + branchInfo().label + '. Turno anterior cerrado.');
  }

  function openConfirm(options) {
    state.confirmCallback = options.onConfirm || null;
    byId('confirmActionTitle').textContent = options.title || 'Confirmar acción';
    byId('confirmActionMessage').textContent = options.message || '';
    byId('confirmActionOk').textContent = options.confirmLabel || 'Continuar';
    openModal('confirmActionModal', 'confirmActionOk');
  }

  function confirmAction() {
    const callback = state.confirmCallback;
    state.confirmCallback = null;
    closeModal('confirmActionModal');
    if (callback) callback();
  }

  function resetSaleDraft() {
    state.cart = [];
    state.customer = null;
    state.search = '';
    state.family = 'Todas';
    state.lastAddedId = null;
    byId('productSearch').value = '';
    renderFamilies();
    renderProducts();
    renderTicket();
  }

  function focusSaleSearch() {
    if (state.view === 'venta') {
      setTimeout(() => byId('productSearch').focus({ preventScroll: true }), 40);
    }
  }

  function startNewSale() {
    const discard = () => {
      closeTicketDrawer();
      resetSaleDraft();
      focusSaleSearch();
      showToast('Nueva venta lista. El folio temporal se conserva.');
    };
    if (!state.cart.length) {
      discard();
      return;
    }
    openConfirm({
      title: 'Descartar ticket actual',
      message: 'El ticket en curso tiene ' + cartCount() + (cartCount() === 1 ? ' artículo' : ' artículos') +
        ' por ' + money(cartTotal()) + '. Si quieres recuperarlo después, guárdalo como venta pendiente.',
      confirmLabel: 'Descartar y continuar',
      onConfirm: discard
    });
  }

  function parkSale() {
    if (!currentShift().open) {
      showToast('Abre un turno antes de guardar ventas pendientes.', 'warn');
      switchView('turno');
      return;
    }
    if (!state.cart.length) {
      showToast('No hay una venta en curso para guardar.', 'warn');
      return;
    }
    const number = state.pendingSeq[branchKey()];
    const id = 'VP-' + String(number).padStart(4, '0');
    const now = new Date();
    pendingSales().unshift({
      id,
      lines: clone(state.cart),
      customerId: state.customer ? state.customer.id : null,
      customerName: state.customer ? state.customer.name : 'Público en general',
      total: cartTotal(),
      count: cartCount(),
      search: state.search,
      family: state.family,
      createdAt: now.toISOString(),
      time: timeFormat.format(now)
    });
    state.pendingSeq[branchKey()] = number + 1;
    resetSaleDraft();
    renderShift();
    renderPendingSales();
    focusSaleSearch();
    showToast('Venta ' + id + ' guardada. Recupérala en Ventas pendientes.');
  }

  function renderPendingSales() {
    const list = pendingSales();
    byId('pendingCount').textContent = String(list.length);
    byId('pendingSub').textContent = company().short + ', ' + branchInfo().label + '. No reservan inventario.';
    byId('pendingList').innerHTML = list.length ? list.map((sale) => {
      return '<div class="pending-item">' +
        '<div class="pending-item-top"><strong>' + sale.id + '</strong><span class="tag muted">' + sale.time + '</span></div>' +
        '<div class="pending-item-main"><span>' + escapeHtml(sale.customerName) + ', ' + sale.count + (sale.count === 1 ? ' artículo' : ' artículos') + '</span><strong>' + money(sale.total) + '</strong></div>' +
        '<div class="pending-item-foot"><span>Guardada hoy, turno ' + currentShift().number + '</span>' +
          '<span class="pending-item-actions">' +
            '<button class="pending-delete" data-pending-delete="' + sale.id + '" aria-label="Eliminar ' + sale.id + '"><svg aria-hidden="true"><use href="#i-trash"/></svg></button>' +
            '<button class="pending-recover" data-pending-recover="' + sale.id + '">Recuperar</button>' +
          '</span>' +
        '</div>' +
      '</div>';
    }).join('') : '<div class="pending-empty">No hay ventas pendientes en esta sucursal. Guarda una venta con F3 para recuperarla después.</div>';
  }

  function openPendingModal() {
    renderPendingSales();
    openModal('pendingModal');
  }

  function handlePendingAction(event) {
    const recover = event.target.closest('[data-pending-recover]');
    if (recover) {
      const id = recover.dataset.pendingRecover;
      if (state.cart.length) {
        openConfirm({
          title: 'Recuperar venta pendiente',
          message: 'El ticket en curso tiene ' + cartCount() + ' artículos. Al recuperar ' + id + ' se reemplazará ese contenido.',
          confirmLabel: 'Recuperar ' + id,
          onConfirm: () => recoverPendingSale(id)
        });
      } else {
        recoverPendingSale(id);
      }
      return;
    }
    const remove = event.target.closest('[data-pending-delete]');
    if (remove) {
      const id = remove.dataset.pendingDelete;
      openConfirm({
        title: 'Eliminar venta pendiente',
        message: id + ' se eliminará de forma definitiva. El inventario no se modificó al guardarla.',
        confirmLabel: 'Eliminar ' + id,
        onConfirm: () => {
          state.pendingSales[branchKey()] = pendingSales().filter((sale) => sale.id !== id);
          renderPendingSales();
          renderShift();
          openPendingModal();
          showToast('Venta pendiente ' + id + ' eliminada.');
        }
      });
    }
  }

  function recoverPendingSale(id) {
    const list = pendingSales();
    const index = list.findIndex((sale) => sale.id === id);
    if (index < 0) return;
    const sale = list[index];
    const restored = sale.lines.filter((line) => productById(line.id));
    if (!restored.length) {
      showToast('Los productos de ' + id + ' ya no están disponibles en esta empresa.', 'warn');
      return;
    }
    state.cart = clone(restored);
    state.customer = sale.customerId
      ? company().customers.find((customer) => customer.id === sale.customerId) || null
      : null;
    state.search = sale.search || '';
    state.family = sale.family || 'Todas';
    byId('productSearch').value = state.search;
    list.splice(index, 1);
    renderFamilies();
    renderProducts();
    renderTicket();
    renderShift();
    closeModal('pendingModal');
    switchView('venta');
    showToast('Venta pendiente ' + id + ' recuperada.');
    focusSaleSearch();
  }

  function openPayModal() {
    if (!currentShift().open) {
      showToast('Abre un turno para registrar ventas.', 'warn');
      switchView('turno');
      return;
    }
    if (!state.cart.length) {
      showToast('Agrega al menos un producto al ticket.', 'warn');
      return;
    }
    state.method = 'cash';
    byId('payForm').hidden = false;
    byId('paySuccess').hidden = true;
    byId('cashReceived').value = '';
    byId('mixedCash').value = '';
    byId('mixedCard').value = '';
    byId('cardReference').value = '';
    byId('transferReference').value = '';
    byId('paySub').textContent = branchInfo().register + ', turno ' + currentShift().number;
    byId('payTotal').textContent = money(cartTotal());
    buildQuickCash();
    updatePayMethod();
    openModal('payModal', 'cashReceived');
  }

  function buildQuickCash() {
    const total = cartTotal();
    const candidates = Array.from(new Set([
      total,
      Math.ceil(total / 10000) * 10000,
      Math.ceil(total / 100000) * 100000
    ]));
    byId('quickCash').innerHTML = candidates.map((amount, index) => {
      const label = index === 0 ? 'Exacto' : money(amount);
      return '<button data-cash="' + amount + '">' + label + '</button>';
    }).join('');
  }

  function updatePayMethod() {
    document.querySelectorAll('.method').forEach((button) => {
      const active = button.dataset.method === state.method;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    document.querySelectorAll('.pay-panel').forEach((panel) => {
      panel.hidden = panel.dataset.panel !== state.method;
    });
    updatePayValidation();
  }

  function paymentSnapshot() {
    const total = cartTotal();
    if (state.method === 'cash') {
      const received = toCents(byId('cashReceived').value);
      return {
        valid: received >= total,
        total,
        cash: total,
        card: 0,
        transfer: 0,
        received,
        change: Math.max(0, received - total),
        shortfall: Math.max(0, total - received)
      };
    }
    if (state.method === 'card') {
      return { valid: true, total, cash: 0, card: total, transfer: 0, received: total, change: 0, shortfall: 0 };
    }
    if (state.method === 'transfer') {
      return { valid: true, total, cash: 0, card: 0, transfer: total, received: total, change: 0, shortfall: 0 };
    }
    const cash = toCents(byId('mixedCash').value);
    const card = toCents(byId('mixedCard').value);
    const sum = cash + card;
    return {
      valid: sum >= total,
      total,
      cash: Math.min(cash, total),
      card: Math.max(0, Math.min(card, total - Math.min(cash, total))),
      transfer: 0,
      received: sum,
      change: Math.max(0, sum - total),
      shortfall: Math.max(0, total - sum)
    };
  }

  function updatePayValidation() {
    const payment = paymentSnapshot();
    if (state.method === 'cash') {
      const change = byId('changeDue');
      change.textContent = payment.received === 0
        ? money(0)
        : (payment.valid ? money(payment.change) : 'Faltan ' + money(payment.shortfall));
      change.closest('.change-row').classList.toggle('is-short', payment.received > 0 && !payment.valid);
    } else if (state.method === 'mixed') {
      const change = byId('mixedChange');
      change.textContent = payment.received === 0
        ? money(0)
        : (payment.valid ? money(payment.change) : 'Faltan ' + money(payment.shortfall));
      change.closest('.change-row').classList.toggle('is-short', payment.received > 0 && !payment.valid);
    }
    byId('confirmPay').disabled = !payment.valid;
    byId('payTotal').textContent = money(payment.total);
  }

  function confirmPayment() {
    const payment = paymentSnapshot();
    if (!payment.valid) {
      showToast('El monto recibido no cubre el total de la venta.', 'warn');
      return;
    }
    payment.method = state.method;
    completeSale(payment);
  }

  function reportAddRevenue(amount) {
    const report = currentReport();
    report.daySales += amount;
    report.chart[report.chart.length - 1] = report.daySales;
  }

  function reportAddPayment(method, amount) {
    const report = currentReport();
    if (method === 'cash' || method === 'card' || method === 'transfer') {
      report.payments[method] = (report.payments[method] || 0) + amount;
    } else if (method === 'credit') {
      report.payments.credit = (report.payments.credit || 0) + amount;
    }
  }

  function completeSale(payment) {
    const c = company();
    const shift = currentShift();
    const lines = cartLines();
    const shortage = lines.find((line) => !line.product.service && line.qty > stockFor(line.product, activeBranch()));
    if (shortage) {
      closeModal('payModal');
      closeModal('creditModal');
      renderProducts();
      renderTicket();
      showToast('Stock insuficiente de ' + stockShortageLabel(shortage.product, stockFor(shortage.product, activeBranch())), 'warn');
      return;
    }
    const folioNumber = state.folios[state.companyId];
    const folio = c.serie + '-' + String(folioNumber).padStart(6, '0');
    const method = payment.method || state.method;
    const methodLabels = { cash: 'Efectivo', card: 'Tarjeta', transfer: 'Transferencia', mixed: 'Pago mixto', credit: 'Crédito' };
    const wasOnline = state.online;
    const creditCustomer = state.customer;
    const customerName = creditCustomer ? creditCustomer.name : 'Público en general';
    const customerRfc = creditCustomer ? creditCustomer.rfc : '';

    shift.tickets += 1;
    shift.salesTotal += payment.total;
    if (method === 'cash') shift.cashSales += payment.total;
    if (method === 'card') shift.cardSales += payment.total;
    if (method === 'transfer') shift.transferSales += payment.total;
    if (method === 'credit') shift.creditSales = (shift.creditSales || 0) + payment.total;
    if (method === 'mixed') {
      shift.cashSales += payment.cash;
      shift.cardSales += payment.card;
    }

    const report = currentReport();
    reportAddRevenue(payment.total);
    report.tickets += 1;
    if (method === 'mixed') {
      reportAddPayment('cash', payment.cash);
      reportAddPayment('card', payment.card);
    } else {
      reportAddPayment(method, payment.total);
    }

    if (method === 'credit' && creditCustomer && creditCustomer.credit != null) {
      creditCustomer.credit = Math.max(0, creditCustomer.credit - payment.total);
    }

    lines.forEach((line) => {
      if (!line.product.service) {
        adjustStock(line.product.id, activeBranch(), -line.qty);
      }
    });

    salesHistory().unshift({
      id: folio,
      time: timeFormat.format(new Date()),
      customer: customerName,
      rfc: customerRfc,
      total: payment.total,
      method,
      methodLabel: method === 'credit' && creditCustomer ? creditCustomer.terms : methodLabels[method],
      invoiced: false,
      ...(method === 'credit' && creditCustomer ? {
        customerId: creditCustomer.id,
        creditPaid: 0,
        creditBalance: payment.total,
        creditDue: isoDateInput(addDays(new Date(), creditTermDays(creditCustomer.terms)))
      } : {}),
      lines: lines.map((line) => ({
        productId: line.product.id,
        name: line.product.name,
        sku: line.product.sku,
        qty: line.qty,
        price: line.product.price,
        returned: 0
      }))
    });

    state.folios[state.companyId] = folioNumber + 1;
    if (!state.online) state.pending += 1;
    state.lastSale = {
      folio,
      total: payment.total,
      change: payment.change,
      method: methodLabels[method],
      online: wasOnline
    };
    state.cart = [];
    state.customer = null;
    state.returnSaleId = null;
    state.returnQty = [];
    state.returnResolution = 'refund';
    state.returnSuccess = null;
    resetExchangeSelection();

    byId('payForm').hidden = true;
    byId('paySuccess').hidden = false;
    byId('successTitle').textContent = method === 'credit' ? 'Venta a crédito registrada' : 'Venta cobrada';
    byId('successSub').textContent = method === 'credit'
      ? 'Ticket ' + folio + ' a nombre de ' + customerName + ', ' + (creditCustomer ? creditCustomer.terms : 'cuenta del cliente') + '.'
      : 'Ticket ' + folio + ' guardado en ' + branchInfo().register + '.';
    byId('successAmount').textContent = money(payment.total);
    byId('successChangeRow').hidden = method === 'credit';
    byId('successChange').textContent = money(payment.change);
    byId('successMethod').textContent = method === 'credit' && creditCustomer
      ? creditCustomer.terms
      : methodLabels[method];
    byId('successSync').textContent = wasOnline ? 'Enviado al servidor' : 'En cola de sincronización';
    byId('printStatus').innerHTML = '<span class="spinner"></span>Enviando a POS80…';

    if (printTimer) clearTimeout(printTimer);
    printTimer = setTimeout(() => {
      byId('printStatus').innerHTML = '<svg aria-hidden="true" style="width:13px;height:13px;color:var(--pine-600)"><use href="#i-check-circle"/></svg>Ticket impreso en POS80';
    }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 950);

    if (method === 'credit') {
      openModal('payModal', 'successNewSaleBtn');
    }

    renderProducts();
    renderTicket();
    renderShift();
    renderInventory();
    renderReturns();
    renderPayments();
    renderReports();
    renderContext();
    renderConnection();
    renderIntercompany();
  }

  function reprintLastTicket() {
    if (!state.lastSale) {
      showToast('Todavía no hay un ticket cobrado en esta sesión.', 'warn');
      return;
    }
    showToast('Ticket ' + state.lastSale.folio + ' reenviado a POS80.');
  }

  function setOnline(online) {
    state.online = online;
    if (!online) state.syncing = false;
    renderConnection();
    renderInvoices();
    if (online) {
      showToast('Conexión restablecida.');
      if (state.pending) syncPending();
    } else {
      showToast('Modo sin conexión. La venta, el ticket y la caja siguen disponibles.', 'warn');
    }
  }

  function syncPending() {
    if (!state.online) {
      showToast('Sin conexión no se puede sincronizar.', 'warn');
      return;
    }
    if (state.syncing) return;
    if (!state.pending) {
      showToast('No hay operaciones pendientes.');
      return;
    }
    const count = state.pending;
    state.syncing = true;
    renderConnection();
    setTimeout(() => {
      state.syncing = false;
      state.pending = 0;
      renderConnection();
      showToast('Se sincronizaron ' + count + (count === 1 ? ' operación.' : ' operaciones.'));
    }, 1500);
  }

  function handleShiftButton() {
    const shift = currentShift();
    if (!shift.open) {
      shift.open = true;
      shift.number += 1;
      shift.openedAt = timeFormat.format(new Date());
      shift.tickets = 0;
      shift.salesTotal = 0;
      shift.cashSales = 0;
      shift.cardSales = 0;
      shift.transferSales = 0;
      shift.creditSales = 0;
      shift.cashRefunds = 0;
      shift.opening = 150000;
      shift.withdrawals = 0;
      shift.counts = DENOMS.map(() => 0);
      state.managerView = false;
      renderShift();
      renderContext();
      renderConnection();
      showToast('Turno ' + shift.number + ' abierto con fondo de caja de ' + money(150000) + '.');
      return;
    }
    const pending = pendingSaleCount();
    if (pending) {
      showToast('Hay ' + pending + (pending === 1 ? ' venta pendiente' : ' ventas pendientes') + '. Recupéralas o elimínalas antes de cerrar el turno.', 'warn');
      return;
    }
    const counted = shift.counts.reduce((sum, count, index) => sum + (Number(count) || 0) * DENOMS[index].value, 0);
    if (!counted) {
      showToast('Captura el arqueo ciego antes de cerrar el turno.', 'warn');
      const firstInput = document.querySelector('#countTableBody .count-input');
      if (firstInput) firstInput.focus();
      return;
    }
    byId('managerPin').value = '';
    updateCountSummary();
    openModal('closeShiftModal', 'managerPin');
  }

  function confirmCloseShift() {
    if (pendingSaleCount()) {
      closeModal('closeShiftModal');
      showToast('No se puede cerrar el turno con ventas pendientes.', 'warn');
      return;
    }
    if (byId('managerPin').value !== '1234') {
      showToast('PIN incorrecto. Usa 1234 en esta demostración.', 'error');
      byId('managerPin').focus();
      return;
    }
    currentShift().open = false;
    closeModal('closeShiftModal');
    renderShift();
    renderContext();
    showToast('Corte Z generado. La caja queda bloqueada hasta abrir un turno.');
  }

  function openCorteX() {
    const shift = currentShift();
    const c = company();
    if (!shift.open) {
      showToast('El turno ya está cerrado.', 'warn');
      return;
    }
    byId('xCompany').textContent = c.short;
    byId('xRfc').textContent = 'RFC ' + c.rfc;
    byId('xBranchRegister').textContent = branchInfo().label + ', ' + branchInfo().register;
    byId('xCashier').textContent = 'Turno ' + shift.number + ', ' + branchInfo().cashier;
    byId('xDate').textContent = dateFormat.format(new Date()).replace(',', '') + ', ' + timeFormat.format(new Date());
    byId('xCutNumber').textContent = '#' + shift.number;
    byId('xSales').textContent = money(shift.salesTotal);
    byId('xTickets').textContent = String(shift.tickets);
    byId('xCash').textContent = money(shift.cashSales);
    byId('xCard').textContent = money(shift.cardSales);
    byId('xTransfer').textContent = money(shift.transferSales);
    const creditSales = shift.creditSales || 0;
    byId('xCreditRow').hidden = creditSales === 0;
    byId('xCredit').textContent = money(creditSales);
    byId('xTotal').textContent = money(shift.cashSales + shift.cardSales + shift.transferSales + creditSales);
    byId('xExpected').textContent = money(expectedCash());
    openModal('corteXLayer');
  }

  function requestRequesterWarehouse() {
    return activeBranch();
  }

  function canFulfillTransfer(doc) {
    return Boolean(doc) && transferStatus(doc) === 'solicitud' && doc.supplier === activeBranch();
  }

  function canReceiveTransfer(doc) {
    const status = doc ? transferStatus(doc) : '';
    return Boolean(doc) && Boolean(doc.transferGuide) && (status === 'en_transito' || status === 'recepcion_parcial') && doc.requester === activeBranch();
  }

  function requestDraftPieces() {
    return state.requestDraft.reduce((sum, line) => sum + (Number(line.qty) || 0), 0);
  }

  function updateRequestTotals() {
    const pieces = requestDraftPieces();
    byId('requestLinesMeta').textContent = state.requestDraft.length + (state.requestDraft.length === 1 ? ' línea' : ' líneas');
    byId('requestFooterMeta').textContent = state.requestDraft.length + (state.requestDraft.length === 1 ? ' línea' : ' líneas') + ' · ' + pieces + (pieces === 1 ? ' pieza' : ' piezas');
  }

  function renderRequestSupplierOptions(requester) {
    const keys = ['principal', 'alterno'].filter((key) => key !== requester);
    byId('requestSupplier').innerHTML = keys.map((key) =>
      '<option value="' + key + '">' + escapeHtml(warehouseBodegaLabel(key)) + '</option>'
    ).join('');
    if (!keys.includes(state.requestSupplier)) state.requestSupplier = keys[0] || 'principal';
    byId('requestSupplier').value = state.requestSupplier;
  }

  function compactCode(value) {
    return normalize(value).replace(/[^a-z0-9]/g, '');
  }

  function requestSearchMatches(query) {
    const clean = query.trim();
    if (!clean) return [];
    const tokens = normalize(clean).split(/\s+/).filter(Boolean);
    const compact = compactCode(clean);
    const matches = products().filter((product) => {
      if (product.service) return false;
      const text = normalize([product.name, product.sku, product.family].join(' '));
      return tokens.every((token) => text.includes(token)) || (compact && compactCode(product.sku) === compact);
    });
    const exact = matches.find((product) => compactCode(product.sku) === compact);
    return exact ? [exact].concat(matches.filter((product) => product !== exact)) : matches;
  }

  function hideRequestSearchResults() {
    const box = byId('requestProductResults');
    if (!box) return;
    box.hidden = true;
    byId('requestProductSearch').setAttribute('aria-expanded', 'false');
  }

  function clearRequestSearch() {
    state.requestSearchIndex = 0;
    byId('requestProductSearch').value = '';
    hideRequestSearchResults();
  }

  function requestQuantity() {
    return Math.max(1, Number.parseInt(byId('requestQty').value, 10) || 1);
  }

  function renderRequestSearchResults() {
    const input = byId('requestProductSearch');
    const box = byId('requestProductResults');
    const query = input.value.trim();
    if (!query) {
      hideRequestSearchResults();
      return;
    }
    const supplier = state.requestSupplier || 'principal';
    const matches = requestSearchMatches(query).slice(0, 7);
    if (!matches.length) {
      box.innerHTML = '<div class="lookup-empty"><strong>Sin coincidencias</strong><span>Verifica el código o busca por nombre.</span></div>';
      box.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      return;
    }
    state.requestSearchIndex = Math.min(state.requestSearchIndex, matches.length - 1);
    box.innerHTML = matches.map((product, index) => {
      const available = stockFor(product, supplier);
      const active = index === state.requestSearchIndex;
      return '<button class="lookup-result' + (active ? ' is-active' : '') + (available ? '' : ' is-out') + '" type="button" role="option" aria-selected="' + (active ? 'true' : 'false') + '" data-request-product="' + product.id + '" data-result-index="' + index + '"' + (available ? '' : ' disabled') + '>' +
        '<span class="lookup-code">' + escapeHtml(product.sku) + '</span>' +
        '<span class="lookup-copy"><strong>' + escapeHtml(product.name) + '</strong><small>' + escapeHtml(product.family) + '</small></span>' +
        '<span class="lookup-stock">' + (available ? available + ' disp.' : 'Sin existencia') + '</span>' +
      '</button>';
    }).join('');
    box.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    const active = box.querySelector('.lookup-result.is-active');
    if (active) {
      const top = active.offsetTop;
      const bottom = top + active.offsetHeight;
      if (top < box.scrollTop) box.scrollTop = top;
      if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight;
    }
  }

  function addProductToRequest(product, requested) {
    const supplier = state.requestSupplier;
    const available = stockFor(product, supplier);
    if (available <= 0) {
      showToast('La bodega surtidora no tiene existencias de ' + product.name + '.', 'warn');
      return;
    }
    const existing = state.requestDraft.find((line) => line.productId === product.id);
    const nextQty = (existing ? existing.qty : 0) + requested;
    if (nextQty > available) {
      showToast('Solo hay ' + available + ' piezas de ' + product.name + ' en ' + warehouseShortName(supplier) + '.', 'warn');
      return;
    }
    if (existing) {
      existing.qty = nextQty;
    } else {
      state.requestDraft.push({ productId: product.id, qty: requested });
    }
    byId('requestQty').value = '1';
    clearRequestSearch();
    renderRequestDraft();
    byId('requestProductSearch').focus({ preventScroll: true });
  }

  function renderRequestDraft() {
    const supplier = state.requestSupplier || 'principal';
    const box = byId('requestLines');
    if (!state.requestDraft.length) {
      box.innerHTML = '<div class="request-lines-empty"><svg aria-hidden="true"><use href="#i-box"/></svg><div><strong>Sin partidas todavía</strong><span>Agrega los productos que necesita la bodega solicitante.</span></div></div>';
    } else {
      box.innerHTML = state.requestDraft.map((line) => {
        const product = productById(line.productId);
        if (!product) return '';
        const available = stockFor(product, supplier);
        const issue = line.qty <= 0 || line.qty > available;
        return '<div class="request-line' + (issue ? ' has-issue' : '') + '" data-request-line="' + product.id + '">' +
          '<span class="request-line-marker"><svg aria-hidden="true"><use href="#i-box"/></svg></span>' +
          '<div class="request-line-copy"><strong>' + escapeHtml(product.name) + '</strong><span>' + escapeHtml(product.sku) + ' · ' + available + ' disponibles en ' + escapeHtml(warehouseShortName(supplier)) + '</span>' +
            (issue ? '<small>Solo hay ' + available + ' disponibles</small>' : '') +
          '</div>' +
          '<label class="request-line-qty"><span>Piezas</span><input type="number" min="1" max="' + available + '" step="1" inputmode="numeric" value="' + line.qty + '" data-request-qty="' + product.id + '"></label>' +
          '<button class="icon-btn request-line-remove" type="button" data-remove-request="' + product.id + '" aria-label="Quitar ' + escapeHtml(product.name) + '"><svg aria-hidden="true"><use href="#i-trash"/></svg></button>' +
        '</div>';
      }).join('');
    }
    updateRequestTotals();
  }

  function openTransferPanel() {
    const requester = requestRequesterWarehouse();
    state.requestSupplier = requester === 'principal' ? 'alterno' : 'principal';
    state.requestDraft = [];
    byId('requestFromWarehouse').textContent = warehouseBodegaLabel(requester);
    renderRequestSupplierOptions(requester);
    clearRequestSearch();
    byId('requestQty').value = '1';
    byId('requestNote').value = '';
    renderRequestDraft();
    openModal('transferLayer', 'requestProductSearch');
  }

  function addRequestLine() {
    const input = byId('requestProductSearch');
    const query = input.value.trim();
    if (!query) {
      showToast('Escanea o escribe el código del producto para agregarlo.', 'warn');
      input.focus();
      return;
    }
    const matches = requestSearchMatches(query).slice(0, 7);
    if (!matches.length) {
      showToast('No se encontró un producto con “' + query + '”. Revisa el código o el nombre.', 'warn');
      renderRequestSearchResults();
      input.focus();
      return;
    }
    const index = Math.min(state.requestSearchIndex, matches.length - 1);
    addProductToRequest(matches[index], requestQuantity());
  }

  function handleRequestSearchKeydown(event) {
    const input = byId('requestProductSearch');
    const box = byId('requestProductResults');
    if (event.key === 'Escape') {
      if (!box.hidden) {
        event.preventDefault();
        event.stopPropagation();
        hideRequestSearchResults();
        return;
      }
      if (input.value) {
        event.preventDefault();
        event.stopPropagation();
        clearRequestSearch();
      }
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      addRequestLine();
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const matches = requestSearchMatches(input.value).slice(0, 7);
    if (!matches.length) return;
    event.preventDefault();
    if (box.hidden) {
      state.requestSearchIndex = event.key === 'ArrowDown' ? 0 : matches.length - 1;
    } else {
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      state.requestSearchIndex = (state.requestSearchIndex + delta + matches.length) % matches.length;
    }
    renderRequestSearchResults();
  }

  function createTransfer() {
    const requester = requestRequesterWarehouse();
    const supplier = state.requestSupplier;
    if (!state.requestDraft.length) {
      showToast('Agrega al menos un producto al pedido.', 'warn');
      return;
    }
    const invalid = state.requestDraft.find((line) => {
      const product = productById(line.productId);
      return !product || line.qty <= 0 || line.qty > stockFor(product, supplier);
    });
    if (invalid) {
      const product = productById(invalid.productId);
      showToast('Revisa las cantidades de ' + (product ? product.name : 'las partidas') + ' contra la existencia disponible.', 'warn');
      return;
    }
    state.transferSeq[state.companyId] += 1;
    const seq = state.transferSeq[state.companyId];
    const id = 'PED-' + String(seq).padStart(4, '0');
    const user = state.session;
    const doc = {
      id, seq, requester, supplier,
      createdAt: new Date().toISOString(),
      requestedBy: user ? user.name : company().cashier,
      note: byId('requestNote').value.trim(),
      lines: state.requestDraft.map((line) => ({ productId: line.productId, requested: line.qty, shipped: 0 })),
      transferGuide: null,
      receptionGuides: []
    };
    state.transfers[state.companyId].push(doc);
    state.requestDraft = [];
    state.requestSupplier = null;
    clearRequestSearch();
    closeModal('transferLayer');
    state.inventoryTab = 'transfers';
    state.selectedTransferId = null;
    renderInventory();
    showToast('Pedido ' + id + ' guardado. ' + branchInfo().label + ' espera que ' + warehouseBodegaLabel(doc.supplier) + ' genere la guía.');
  }

  function transferLineRows(doc) {
    return doc.lines.map((line) => {
      const product = productById(line.productId);
      const received = transferReceivedFor(line.productId, doc);
      const shipped = line.shipped || 0;
      const pending = Math.max(0, shipped - received);
      return {
        product, line, received, shipped, pending,
        name: product ? product.name : 'Producto no disponible',
        sku: product ? product.sku : line.productId
      };
    });
  }

  function openTransferDetail(id) {
    const doc = transferById(id);
    if (!doc) return;
    state.selectedTransferId = id;
    const status = transferStatus(doc);
    const meta = transferStatusMeta(doc);
    const totals = transferTotals(doc);
    const guide = doc.transferGuide;
    const rows = transferLineRows(doc);

    byId('transferDetailKicker').textContent = guide ? 'Transferencia interna' : 'Pedido de mercancía';
    byId('transferDetailTitle').textContent = doc.id;
    byId('transferDetailSub').textContent = warehouseBodegaLabel(doc.requester) + ' solicitó a ' + warehouseBodegaLabel(doc.supplier);

    const chain = [
      '<div class="doc-chain-item">' +
        '<span class="doc-type"><svg aria-hidden="true"><use href="#i-receipt"/></svg></span>' +
        '<div class="doc-chain-copy"><strong>' + escapeHtml(doc.id) + '</strong><span>Pedido original · ' + totals.requested + ' piezas</span><small>' + escapeHtml(doc.requestedBy || '') + ' · ' + escapeHtml(transferDateLabel(doc.createdAt)) + '</small></div>' +
        '<span class="tag muted">Original</span>' +
      '</div>',
      '<span class="doc-chain-line"></span>'
    ];
    if (guide) {
      chain.push(
        '<div class="doc-chain-item">' +
          '<span class="doc-type"><svg aria-hidden="true"><use href="#i-truck"/></svg></span>' +
          '<div class="doc-chain-copy"><strong>' + escapeHtml(guide.id) + '</strong><span>Copia de ' + escapeHtml(doc.id) + ' · ' + totals.shipped + ' piezas</span><small>' + escapeHtml(guide.shippedBy || '') + ' · ' + escapeHtml(transferDateLabel(guide.createdAt)) + '</small></div>' +
          '<span class="tag info">Copia</span>' +
        '</div>',
        '<span class="doc-chain-line"></span>'
      );
      (doc.receptionGuides || []).forEach((reception) => {
        const pieces = (reception.lines || []).reduce((sum, line) => sum + line.qty, 0);
        chain.push(
          '<div class="doc-chain-item">' +
            '<span class="doc-type"><svg aria-hidden="true"><use href="#i-box"/></svg></span>' +
            '<div class="doc-chain-copy"><strong>' + escapeHtml(reception.id) + '</strong><span>Copia de ' + escapeHtml(guide.id) + ' · ' + pieces + ' piezas recibidas</span><small>' + escapeHtml(reception.receivedBy || '') + ' · ' + escapeHtml(transferDateLabel(reception.createdAt)) + '</small></div>' +
            '<span class="tag ok">Recibida</span>' +
          '</div>',
          '<span class="doc-chain-line"></span>'
        );
      });
      if (totals.pending > 0) {
        chain.push(
          '<div class="doc-chain-item is-pending">' +
            '<span class="doc-type"><svg aria-hidden="true"><use href="#i-clock"/></svg></span>' +
            '<div class="doc-chain-copy"><strong>Recepción pendiente</strong><span>' + totals.pending + ' piezas siguen en la guía ' + escapeHtml(guide.id) + '</span><small>La bodega solicitante debe revisar la mercancía restante.</small></div>' +
            '<span class="tag warn">Pendiente</span>' +
          '</div>'
        );
      }
    } else {
      chain.push(
        '<div class="doc-chain-item is-pending">' +
          '<span class="doc-type"><svg aria-hidden="true"><use href="#i-truck"/></svg></span>' +
          '<div class="doc-chain-copy"><strong>Guía de traslado</strong><span>Se genera al surtir el pedido</span><small>La guía hereda automáticamente estas partidas.</small></div>' +
          '<span class="tag muted">Pendiente</span>' +
        '</div>'
      );
    }

    const lineTable = rows.map((row) => {
      return '<tr>' +
        '<td><span class="cell-title">' + escapeHtml(row.name) + '</span><span class="cell-sub">' + escapeHtml(row.sku) + '</span></td>' +
        '<td class="num">' + row.line.requested + '</td>' +
        '<td class="num">' + (guide ? row.shipped : '—') + '</td>' +
        '<td class="num">' + (guide ? row.received : '—') + '</td>' +
        '<td class="num' + (row.pending > 0 ? ' doc-pending-cell' : '') + '">' + (guide ? row.pending : '—') + '</td>' +
      '</tr>';
    }).join('');

    const notes = [];
    if (doc.note) notes.push('<div><span>Nota del pedido</span><p>' + escapeHtml(doc.note) + '</p></div>');
    if (guide && guide.note) notes.push('<div><span>Nota de la guía</span><p>' + escapeHtml(guide.note) + '</p></div>');
    const lastReception = (doc.receptionGuides || [])[doc.receptionGuides.length - 1];
    if (lastReception && lastReception.note) notes.push('<div><span>Observación de recepción</span><p>' + escapeHtml(lastReception.note) + '</p></div>');

    byId('transferDetailBody').innerHTML =
      '<div class="doc-route">' +
        '<div><span>Surtidora</span><strong>' + escapeHtml(warehouseBodegaLabel(doc.supplier)) + '</strong><small>Origen</small></div>' +
        '<span class="doc-route-arrow"><svg aria-hidden="true"><use href="#i-transfer"/></svg></span>' +
        '<div><span>Solicitante</span><strong>' + escapeHtml(warehouseBodegaLabel(doc.requester)) + '</strong><small>Destino</small></div>' +
        '<span class="tag ' + meta.className + '">' + meta.label + '</span>' +
      '</div>' +
      '<div class="doc-summary">' +
        '<div><span>Pedido</span><strong>' + totals.requested + '</strong><small>piezas</small></div>' +
        '<div><span>Enviado</span><strong>' + totals.shipped + '</strong><small>piezas</small></div>' +
        '<div><span>Recibido</span><strong>' + totals.received + '</strong><small>piezas</small></div>' +
        '<div class="' + (!guide || totals.pending ? 'is-pending' : 'is-ok') + '"><span>' + (guide ? 'Pendiente' : 'Por surtir') + '</span><strong>' + (guide ? totals.pending : totals.requested) + '</strong><small>piezas</small></div>' +
      '</div>' +
      '<div class="doc-section-head"><span>Documentos encadenados</span><span>Sin recaptura</span></div>' +
      '<div class="doc-chain">' + chain.join('') + '</div>' +
      '<div class="doc-section-head"><span>Partidas</span><span>' + doc.lines.length + ' productos</span></div>' +
      '<div class="table-scroll"><table class="data-table doc-lines-table"><thead><tr><th>Producto</th><th class="num">Pedido</th><th class="num">Enviado</th><th class="num">Recibido</th><th class="num">Pendiente</th></tr></thead><tbody>' + lineTable + '</tbody></table></div>' +
      (notes.length ? '<div class="doc-notes">' + notes.join('') + '</div>' : '') +
      (status === 'solicitud'
        ? '<div class="doc-next"><svg aria-hidden="true"><use href="#i-info"/></svg><p>' + (canFulfillTransfer(doc)
          ? 'Este pedido te toca surtirlo. Genera la guía con las piezas que saldrán de ' + escapeHtml(warehouseBodegaLabel(doc.supplier)) + '; hasta entonces no se mueve inventario.'
          : 'El pedido espera que ' + escapeHtml(warehouseBodegaLabel(doc.supplier)) + ' genere la guía. Hasta entonces no se mueve inventario.') + '</p></div>'
        : '') +
      ((status === 'en_transito' || status === 'recepcion_parcial')
        ? '<div class="doc-next"><svg aria-hidden="true"><use href="#i-alert"/></svg><p>' + (canReceiveTransfer(doc)
          ? 'Registra únicamente lo que llegó físicamente. La guía permanece abierta mientras exista mercancía pendiente.'
          : 'La guía debe recibirla ' + escapeHtml(warehouseBodegaLabel(doc.requester)) + '. Aquí solo puedes consultar el documento.') + '</p></div>'
        : '');

    byId('fulfillTransferBtn').hidden = !canFulfillTransfer(doc);
    byId('receiveTransferBtn').hidden = !canReceiveTransfer(doc);
    openModal('transferDetailLayer');
  }

  function openFulfillTransfer() {
    const doc = transferById(state.selectedTransferId);
    if (!doc) return;
    if (!canFulfillTransfer(doc)) {
      showToast('Solo ' + warehouseBodegaLabel(doc.supplier) + ' puede surtir este pedido.', 'warn');
      return;
    }
    const totals = transferTotals(doc);
    state.fulfillDraft = {};
    const shortages = doc.lines.map((line) => {
      const product = productById(line.productId);
      if (!product) return { name: 'Producto no disponible', missing: line.requested, available: 0 };
      const available = stockFor(product, doc.supplier);
      return available < line.requested ? { name: product.name, missing: line.requested - available, available } : null;
    }).filter(Boolean);
    const rows = doc.lines.map((line) => {
      const product = productById(line.productId);
      const available = product ? stockFor(product, doc.supplier) : 0;
      const max = Math.max(0, Math.min(line.requested, available));
      state.fulfillDraft[line.productId] = max;
      const name = product ? product.name : line.productId;
      return '<tr>' +
        '<td><span class="cell-title">' + escapeHtml(name) + '</span><span class="cell-sub">' + escapeHtml(product ? product.sku : '') + '</span></td>' +
        '<td class="num">' + line.requested + '</td>' +
        '<td class="num' + (available < line.requested ? ' doc-pending-cell' : '') + '">' + available + '</td>' +
        '<td class="num"><div class="fulfill-stepper">' +
          '<button class="fulfill-step" type="button" data-fulfill-action="dec" data-fulfill-step="' + line.productId + '" aria-label="Disminuir piezas de ' + escapeHtml(name) + '"' + (max ? '' : ' disabled') + '><svg aria-hidden="true"><use href="#i-minus"/></svg></button>' +
          '<input class="fulfill-qty" type="number" min="0" max="' + max + '" step="1" inputmode="numeric" value="' + max + '" data-fulfill-product="' + line.productId + '" aria-label="Piezas a enviar de ' + escapeHtml(name) + '"' + (max ? '' : ' disabled') + '>' +
          '<button class="fulfill-step" type="button" data-fulfill-action="inc" data-fulfill-step="' + line.productId + '" aria-label="Aumentar piezas de ' + escapeHtml(name) + '" disabled><svg aria-hidden="true"><use href="#i-plus"/></svg></button>' +
        '</div></td>' +
      '</tr>';
    }).join('');

    byId('fulfillSub').textContent = doc.id + ' · ' + warehouseBodegaLabel(doc.supplier) + ' → ' + warehouseBodegaLabel(doc.requester);
    byId('fulfillBody').innerHTML =
      '<div class="fulfill-summary">' +
        '<div><span>Solicitante</span><strong>' + escapeHtml(warehouseBodegaLabel(doc.requester)) + '</strong></div>' +
        '<div><span>Partidas</span><strong>' + doc.lines.length + '</strong><small>' + totals.requested + ' piezas</small></div>' +
        '<div><span>A enviar</span><strong class="fulfill-ship-total" id="fulfillShipTotal">0</strong><small id="fulfillShipMeta">de ' + totals.requested + ' piezas</small></div>' +
      '</div>' +
      (shortages.length
        ? '<div class="callout warn inline-callout"><svg aria-hidden="true"><use href="#i-alert"/></svg><p>Existencia insuficiente para ' + escapeHtml(shortages.map((item) => item.name).join(', ')) + '. Puedes reducir las piezas a enviar; la guía se genera solo con lo que salga de la bodega surtidora.</p></div>'
        : '') +
      '<div class="table-scroll"><table class="data-table doc-lines-table"><thead><tr><th>Producto</th><th class="num">Pedido</th><th class="num">Disponible</th><th class="num">A enviar</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="fulfill-route"><span>Salida</span><strong>' + escapeHtml(warehouseBodegaLabel(doc.supplier)) + '</strong><svg aria-hidden="true"><use href="#i-truck"/></svg><strong>' + escapeHtml(warehouseBodegaLabel(doc.requester)) + '</strong><span>En tránsito</span></div>' +
      '<p class="inline-note"><svg aria-hidden="true"><use href="#i-info"/></svg>Al generar la guía, las piezas salen de la bodega surtidora y quedan en tránsito. La bodega solicitante no aumenta inventario hasta registrar la recepción.</p>';
    updateFulfillTotals();
    openModal('fulfillLayer');
  }

  function updateFulfillTotals() {
    const doc = transferById(state.selectedTransferId);
    if (!doc) return;
    const requested = transferTotals(doc).requested;
    const total = doc.lines.reduce((sum, line) => {
      return sum + Math.max(0, Number(state.fulfillDraft[line.productId]) || 0);
    }, 0);
    const totalEl = byId('fulfillShipTotal');
    if (!totalEl) return;
    totalEl.textContent = String(total);
    totalEl.classList.toggle('is-partial', total < requested);
    byId('fulfillShipMeta').textContent = 'de ' + requested + (requested === 1 ? ' pieza' : ' piezas') + (total < requested ? ' · parcial' : '');
    byId('confirmFulfillTransfer').disabled = total <= 0;
    byId('fulfillBody').querySelectorAll('.fulfill-stepper').forEach((stepper) => {
      const input = stepper.querySelector('input[data-fulfill-product]');
      if (!input) return;
      const qty = Math.max(0, Number.parseInt(input.value, 10) || 0);
      const max = Math.max(0, Number.parseInt(input.max, 10) || 0);
      stepper.querySelector('[data-fulfill-action="dec"]').disabled = qty <= 0;
      stepper.querySelector('[data-fulfill-action="inc"]').disabled = qty >= max;
    });
  }

  function confirmFulfillTransfer() {
    const doc = transferById(state.selectedTransferId);
    if (!doc) return;
    if (!canFulfillTransfer(doc)) {
      showToast('Solo ' + warehouseBodegaLabel(doc.supplier) + ' puede surtir este pedido.', 'warn');
      return;
    }
    const requested = transferTotals(doc).requested;
    const shipment = doc.lines.map((line) => {
      const product = productById(line.productId);
      const available = product ? stockFor(product, doc.supplier) : 0;
      const max = Math.max(0, Math.min(line.requested, available));
      const qty = Math.max(0, Math.min(max, Number.parseInt(state.fulfillDraft[line.productId], 10) || 0));
      return { line, qty };
    });
    const total = shipment.reduce((sum, item) => sum + item.qty, 0);
    if (!total) {
      showToast('Indica al menos una pieza a enviar para generar la guía.', 'warn');
      return;
    }
    shipment.forEach(({ line, qty }) => {
      line.shipped = qty;
      if (qty > 0) {
        adjustStock(line.productId, doc.supplier, -qty);
        adjustStock(line.productId, 'transito', qty);
      }
    });
    doc.transferGuide = {
      id: doc.id.replace('PED-', 'GT-'),
      createdAt: new Date().toISOString(),
      shippedBy: state.session ? state.session.name : company().cashier,
      note: 'Copia de ' + doc.id + (total < requested ? ' · ' + total + ' de ' + requested + ' piezas' : '') + '.'
    };
    state.fulfillDraft = {};
    state.selectedTransferId = null;
    closeModal('fulfillLayer');
    closeModal('transferDetailLayer');
    renderInventory();
    showToast(total < requested
      ? 'Guía ' + doc.transferGuide.id + ' generada con ' + total + ' de ' + requested + ' piezas. ' + warehouseBodegaLabel(doc.requester) + ' ya puede recibirla.'
      : 'Guía ' + doc.transferGuide.id + ' generada. ' + warehouseBodegaLabel(doc.requester) + ' ya puede recibirla.');
  }

  function openReceptionPanel() {
    const doc = transferById(state.selectedTransferId);
    if (!doc) return;
    if (!canReceiveTransfer(doc)) {
      showToast('Solo ' + warehouseBodegaLabel(doc.requester) + ' puede recibir esta guía.', 'warn');
      return;
    }
    const pendingLines = doc.lines.map((line) => {
      const received = transferReceivedFor(line.productId, doc);
      return { productId: line.productId, pending: Math.max(0, (line.shipped || 0) - received) };
    }).filter((line) => line.pending > 0);
    if (!pendingLines.length) {
      showToast('La guía ya no tiene piezas pendientes de recepción.', 'warn');
      return;
    }
    state.receptionDraft = {};
    pendingLines.forEach((line) => { state.receptionDraft[line.productId] = line.pending; });
    const totals = transferTotals(doc);
    byId('receptionSub').textContent = doc.transferGuide.id + ' · Copia de ' + doc.id + ' · ' + warehouseBodegaLabel(doc.requester);
    byId('receptionSummary').innerHTML =
      '<div><span>En guía</span><strong>' + totals.shipped + '</strong><small>piezas enviadas</small></div>' +
      '<div><span>Ya recibidas</span><strong>' + totals.received + '</strong><small>piezas</small></div>' +
      '<div class="is-pending"><span>Pendientes</span><strong>' + totals.pending + '</strong><small>piezas</small></div>';
    byId('receptionLines').innerHTML = doc.lines.map((line) => {
      const product = productById(line.productId);
      const received = transferReceivedFor(line.productId, doc);
      const pending = Math.max(0, (line.shipped || 0) - received);
      if (!product || pending === 0) {
        return '<div class="reception-line is-complete">' +
          '<span class="reception-line-mark"><svg aria-hidden="true"><use href="#i-check"/></svg></span>' +
          '<div class="reception-line-copy"><strong>' + escapeHtml(product ? product.name : line.productId) + '</strong><span>' + pending + ' pendientes</span></div>' +
          '<span class="tag ok">Completo</span>' +
        '</div>';
      }
      return '<div class="reception-line">' +
        '<span class="reception-line-mark"><svg aria-hidden="true"><use href="#i-box"/></svg></span>' +
        '<div class="reception-line-copy"><strong>' + escapeHtml(product.name) + '</strong><span>' + escapeHtml(product.sku) + ' · Enviado ' + (line.shipped || 0) + ' · Ya recibido ' + received + '</span></div>' +
        '<label class="reception-line-qty"><span>Llegaron</span><input type="number" min="0" max="' + pending + '" step="1" inputmode="numeric" value="' + state.receptionDraft[line.productId] + '" data-reception-product="' + line.productId + '"></label>' +
      '</div>';
    }).join('');
    byId('receptionNote').value = '';
    updateReceptionTotals();
    openModal('receptionLayer', 'confirmReceptionGuide');
  }

  function updateReceptionTotals() {
    const doc = transferById(state.selectedTransferId);
    if (!doc) return;
    const pending = doc.lines.reduce((sum, line) => {
      return sum + Math.max(0, (line.shipped || 0) - transferReceivedFor(line.productId, doc));
    }, 0);
    const now = doc.lines.reduce((sum, line) => {
      const linePending = Math.max(0, (line.shipped || 0) - transferReceivedFor(line.productId, doc));
      const qty = Math.max(0, Number(state.receptionDraft[line.productId]) || 0);
      return sum + Math.min(linePending, qty);
    }, 0);
    const after = Math.max(0, pending - now);
    byId('receptionNowTotal').textContent = now + (now === 1 ? ' pieza' : ' piezas');
    byId('receptionAfterPending').textContent = after + (after === 1 ? ' pieza' : ' piezas');
    byId('receptionAfterPending').classList.toggle('is-ok', after === 0);
    byId('confirmReceptionGuide').disabled = now <= 0;
  }

  function confirmReceptionGuide() {
    const doc = transferById(state.selectedTransferId);
    if (!doc) return;
    if (!canReceiveTransfer(doc)) {
      showToast('Solo ' + warehouseBodegaLabel(doc.requester) + ' puede recibir esta guía.', 'warn');
      return;
    }
    const receivedLines = [];
    doc.lines.forEach((line) => {
      const received = transferReceivedFor(line.productId, doc);
      const pending = Math.max(0, (line.shipped || 0) - received);
      const qty = Math.max(0, Math.min(pending, Number.parseInt(state.receptionDraft[line.productId], 10) || 0));
      if (qty > 0) receivedLines.push({ productId: line.productId, qty });
    });
    const total = receivedLines.reduce((sum, line) => sum + line.qty, 0);
    if (!total) {
      showToast('Registra al menos una pieza recibida.', 'warn');
      return;
    }
    receivedLines.forEach((line) => {
      adjustStock(line.productId, doc.requester, line.qty);
      adjustStock(line.productId, 'transito', -line.qty);
    });
    const number = (doc.receptionGuides || []).length + 1;
    doc.receptionGuides.push({
      id: 'GR-' + String(doc.seq).padStart(4, '0') + '-' + String(number).padStart(2, '0'),
      createdAt: new Date().toISOString(),
      receivedBy: state.session ? state.session.name : company().cashier,
      note: byId('receptionNote').value.trim(),
      lines: receivedLines
    });
    const totalPending = transferTotals(doc).pending;
    state.receptionDraft = {};
    closeModal('receptionLayer');
    renderInventory();
    openTransferDetail(doc.id);
    showToast(totalPending
      ? 'Recepción parcial registrada. Quedan ' + totalPending + ' piezas pendientes en ' + doc.transferGuide.id + '.'
      : 'Recepción completa. La guía ' + doc.transferGuide.id + ' quedó cerrada.');
  }

  function printTransferDocument() {
    const doc = transferById(state.selectedTransferId);
    if (!doc) return;
    const documentName = doc.transferGuide ? doc.transferGuide.id : doc.id;
    showToast('Documento ' + documentName + ' enviado a impresión con sus copias encadenadas.');
  }

  function exportInventory() {
    const c = company();
    const rows = [['Producto', 'SKU', 'Familia', 'Stock', 'Mínimo', 'Costo', 'Almacén']];
    products().filter((product) => !product.service).forEach((product) => {
      rows.push([
        product.name,
        product.sku,
        product.family,
        stockFor(product, state.inventoryWarehouse),
        product.min,
        (costOf(product) / 100).toFixed(2),
        warehouseLabel(state.inventoryWarehouse)
      ]);
    });
    downloadCsv('inventario-' + c.id + '-' + new Date().toISOString().slice(0, 10) + '.csv', rows);
    showToast('Inventario exportado a CSV.');
  }

  function exportReport() {
    const chart = currentReport().chart;
    const days = daysRange();
    const rows = [['Fecha', 'Venta del día MXN']];
    chart.forEach((value, index) => {
      rows.push([days[index].toISOString().slice(0, 10), (value / 100).toFixed(2)]);
    });
    downloadCsv('ventas-' + state.companyId + '-' + new Date().toISOString().slice(0, 10) + '.csv', rows);
    showToast('Reporte de ventas exportado a CSV.');
  }

  function downloadCsv(filename, rows) {
    const csv = rows.map((row) => row.map((cell) => '"' + String(cell).replace(/"/g, '""') + '"').join(',')).join('\r\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function openInvoiceModal(invoiceId) {
    const invoice = (state.invoices[branchKey()] || []).find((entry) => entry.id === invoiceId);
    if (!invoice) return;
    state.invoiceTarget = invoiceId;
    byId('invoiceSub').textContent = invoice.id + ', ' + money(invoice.total);
    byId('invoiceRfc').value = invoice.rfc || '';
    byId('invoiceName').value = invoice.rfc ? invoice.customer : '';
    byId('invoiceUse').value = 'G03 Gastos en general';
    byId('invoiceRegime').value = '601 General de Ley Personas Morales';
    byId('invoiceEmail').value = '';
    updateInvoiceOnlineState();
    openModal('invoiceModal', 'invoiceRfc');
  }

  function updateInvoiceOnlineState() {
    byId('invoiceOfflineNote').hidden = state.online;
    const target = (state.invoices[branchKey()] || []).find((entry) => entry.id === state.invoiceTarget);
    byId('confirmInvoice').disabled = !state.online || !target || target.status !== 'Pendiente';
  }

  function confirmInvoice() {
    if (!state.online) {
      showToast('El CFDI no se puede timbrar sin conexión.', 'warn');
      return;
    }
    const target = (state.invoices[branchKey()] || []).find((entry) => entry.id === state.invoiceTarget);
    if (!target) return;
    const rfc = byId('invoiceRfc').value.trim().toUpperCase();
    const name = byId('invoiceName').value.trim();
    const email = byId('invoiceEmail').value.trim();
    if (rfc.length < 12 || !name) {
      showToast('Completa el RFC y la razón social del cliente.', 'warn');
      return;
    }
    if (email && !email.includes('@')) {
      showToast('El correo de facturación no es válido.', 'warn');
      return;
    }
    target.status = 'Facturado';
    target.uuid = fakeUuid().slice(0, 14);
    closeModal('invoiceModal');
    renderInvoices();
    showToast('CFDI timbrado con UUID ' + target.uuid + '.');
  }

  function openGlobalInvoiceModal() {
    if (state.globalIssued[branchKey()]) {
      showToast('La factura global de hoy ya fue emitida.');
      return;
    }
    const c = company();
    const global = currentGlobalInvoice();
    byId('globalModalSub').textContent = c.short + ', ' + branchInfo().label + ', ' + todayLong();
    byId('globalModalAmount').textContent = money(global.amount);
    byId('globalModalTickets').textContent = global.tickets + ' de ' + global.tickets + ' elegibles';
    byId('globalModalFolio').textContent = c.invoiceSerie + '-' + String(c.invoiceNextFolio).padStart(5, '0');
    updateGlobalOnlineState();
    openModal('globalInvoiceModal');
  }

  function updateGlobalOnlineState() {
    byId('globalOfflineNote').hidden = state.online;
    byId('confirmGlobalInvoice').disabled = !state.online || Boolean(state.globalIssued[branchKey()]);
  }

  function confirmGlobalInvoice() {
    if (!state.online) {
      showToast('La factura global requiere conexión con el PAC.', 'warn');
      return;
    }
    const c = company();
    state.globalIssued[branchKey()] = true;
    closeModal('globalInvoiceModal');
    renderInvoices();
    showToast('Factura global ' + c.invoiceSerie + '-' + String(c.invoiceNextFolio).padStart(5, '0') + ' timbrada.');
  }

  function openReceiveModal() {
    if (!state.online) {
      showToast('La recepción intercompany requiere conexión.', 'warn');
      return;
    }
    byId('receiveRejected').textContent = '0';
    openModal('receiveModal');
  }

  function confirmReceive() {
    if (!state.online) {
      showToast('La recepción intercompany requiere conexión.', 'warn');
      return;
    }
    state.intercompanyReceived = true;
    closeModal('receiveModal');
    renderIntercompany();
    showToast('Recepción registrada. Inventario y CxP actualizados en Refacciones La Rueda.');
  }

  function handleLayaway() {
    if (!currentShift().open) {
      showToast('Abre un turno antes de registrar un apartado.', 'warn');
      switchView('turno');
      return;
    }
    if (!state.cart.length) {
      showToast('Agrega productos antes de crear un apartado.', 'warn');
      return;
    }
    if (!state.customer) {
      openCustomerModal('layaway');
      showToast('El apartado requiere un cliente identificado. Regístralo o elige uno existente.', 'warn');
      return;
    }
    openLayawayModal();
  }

  function openLayawayModal() {
    if (!state.cart.length || !state.customer) return;
    const total = cartTotal();
    const deposit = Math.round(total * 0.2);
    const balance = total - deposit;
    const customer = state.customer;
    byId('layawaySub').textContent = branchInfo().register + ', turno ' + currentShift().number;
    byId('layawayCustomer').innerHTML =
      '<span class="customer-icon"><svg aria-hidden="true"><use href="#i-user"/></svg></span>' +
      '<div><strong>' + escapeHtml(customer.name) + '</strong><span>' +
        (customer.rfc ? escapeHtml(customer.rfc) : 'Sin RFC') +
        (customer.phone ? ', ' + escapeHtml(customer.phone) : '') +
      '</span></div>';
    byId('layawayTotal').textContent = money(total);
    byId('layawayDeposit').textContent = money(deposit);
    byId('layawayBalance').textContent = money(balance);
    byId('layawayLines').innerHTML = cartLines().map((line) => {
      return '<div class="layaway-line"><div><strong>' + escapeHtml(line.product.name) + '</strong><span>' +
        line.qty + ' × ' + money(line.product.price) + ', ' + escapeHtml(line.product.sku) +
        '</span></div><b>' + money(line.product.price * line.qty) + '</b></div>';
    }).join('');
    byId('layawayTerm').value = '90';
    const defaultDue = addDays(new Date(), 90);
    byId('layawayDate').value = isoDateInput(defaultDue);
    byId('layawayDate').min = isoDateInput(new Date());
    byId('layawayMethod').value = 'cash';
    updateLayawayDue();
    byId('layawayForm').hidden = false;
    byId('layawaySuccess').hidden = true;
    openModal('layawayModal', 'confirmLayaway');
  }

  function isoDateInput(value) {
    const date = value instanceof Date ? value : new Date(value);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return year + '-' + month + '-' + day;
  }

  function updateLayawayDue() {
    const term = byId('layawayTerm').value;
    const dateField = byId('layawayDateField');
    let due;
    if (term === 'date') {
      dateField.hidden = false;
      if (!byId('layawayDate').value) byId('layawayDate').value = isoDateInput(addDays(new Date(), 90));
      due = new Date(byId('layawayDate').value + 'T12:00:00');
    } else {
      dateField.hidden = true;
      due = addDays(new Date(), 90);
    }
    byId('layawayDue').textContent = shortDate(due);
  }

  function confirmLayaway() {
    if (!state.customer) {
      showToast('Selecciona al cliente del apartado.', 'warn');
      return;
    }
    if (!state.cart.length) {
      showToast('El ticket ya no tiene productos.', 'warn');
      closeModal('layawayModal');
      return;
    }
    const term = byId('layawayTerm').value;
    let dueDate = addDays(new Date(), 90);
    if (term === 'date') {
      const raw = byId('layawayDate').value;
      if (!raw) {
        showToast('Selecciona la fecha límite del apartado.', 'warn');
        return;
      }
      dueDate = new Date(raw + 'T12:00:00');
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (dueDate < today) {
        showToast('La fecha límite no puede ser anterior a hoy.', 'warn');
        return;
      }
    }
    const total = cartTotal();
    const deposit = Math.round(total * 0.2);
    const balance = total - deposit;
    const method = byId('layawayMethod').value;
    const methodLabel = paymentMethodLabel(method);
    const number = state.layawaySeq[branchKey()];
    const id = 'AP-' + String(number).padStart(4, '0');
    const reserved = cartLines().reduce((sum, line) => sum + (line.product.service ? 0 : line.qty), 0);
    const customerName = state.customer.name;

    state.layawaySeq[branchKey()] = number + 1;
    state.layaways[branchKey()].push({
      id,
      customerId: state.customer.id,
      customerName,
      total,
      deposit,
      balance,
      method,
      methodLabel,
      dueDate: isoDateInput(dueDate),
      createdAt: new Date().toISOString(),
      lines: cartLines().map((line) => ({
        productId: line.product.id,
        name: line.product.name,
        sku: line.product.sku,
        qty: line.qty,
        price: line.product.price
      })),
      status: 'Activo'
    });

    cartLines().forEach((line) => {
      if (!line.product.service) {
        adjustStock(line.product.id, activeBranch(), -line.qty);
      }
    });

    if (method === 'cash') currentShift().cashSales += deposit;
    if (method === 'card') currentShift().cardSales += deposit;
    if (method === 'transfer') currentShift().transferSales += deposit;

    state.cart = [];
    state.customer = null;
    state.search = '';
    state.family = 'Todas';
    byId('productSearch').value = '';
    renderFamilies();
    renderProducts();
    renderTicket();
    renderShift();
    renderInventory();
    renderPayments();

    byId('layawayForm').hidden = true;
    byId('layawaySuccess').hidden = false;
    byId('layawaySuccessSub').textContent = id + ' en ' + branchInfo().register + ' para ' + customerName + '.';
    byId('layawaySuccessAmount').textContent = money(total);
    byId('layawaySuccessDeposit').textContent = money(deposit) + ' (' + methodLabel + ')';
    byId('layawaySuccessBalance').textContent = money(balance);
    byId('layawaySuccessDue').textContent = shortDate(dueDate);
    byId('layawaySuccessStock').textContent = reserved + (reserved === 1 ? ' pieza reservada' : ' piezas reservadas');
    showToast('Apartado ' + id + ' creado. Anticipo de ' + money(deposit) + ' registrado en caja.');
  }

  function handleCredit() {
    if (!currentShift().open) {
      showToast('Abre un turno antes de registrar una venta a crédito.', 'warn');
      switchView('turno');
      return;
    }
    if (!state.cart.length) {
      showToast('Agrega productos antes de vender a crédito.', 'warn');
      return;
    }
    if (!state.customer) {
      openCustomerModal('credit');
      showToast('Selecciona o registra al cliente que recibirá el cargo a crédito.', 'warn');
      return;
    }
    if (state.customer.credit == null || state.customer.credit === 0) {
      showToast('El cliente no tiene crédito disponible en esta empresa.', 'warn');
      return;
    }
    if (cartTotal() > state.customer.credit) {
      showToast('La venta excede el crédito disponible. Requiere autorización de gerente.', 'warn');
      return;
    }
    openCreditModal();
  }

  function openCreditModal() {
    const customer = state.customer;
    const total = cartTotal();
    byId('creditSub').textContent = branchInfo().register + ', turno ' + currentShift().number;
    byId('creditCustomer').innerHTML =
      '<span class="customer-icon"><svg aria-hidden="true"><use href="#i-user"/></svg></span>' +
      '<div><strong>' + escapeHtml(customer.name) + '</strong><span>' +
        (customer.rfc ? escapeHtml(customer.rfc) : 'Sin RFC') + ', ' + escapeHtml(customer.terms) +
      '</span></div>';
    byId('creditTotal').textContent = money(total);
    byId('creditAvailable').textContent = money(customer.credit);
    byId('creditRemaining').textContent = money(Math.max(0, customer.credit - total));
    byId('creditDue').textContent = creditDueLabel(customer.terms);
    openModal('creditModal', 'confirmCredit');
  }

  function confirmCreditSale() {
    if (!state.customer || !currentShift().open) {
      closeModal('creditModal');
      showToast('La venta a crédito ya no es válida.', 'warn');
      return;
    }
    if (cartTotal() > state.customer.credit) {
      showToast('El crédito disponible cambió. Actualiza la venta.', 'warn');
      return;
    }
    const total = cartTotal();
    completeSale({
      valid: true,
      total,
      cash: 0,
      card: 0,
      transfer: 0,
      received: total,
      change: 0,
      shortfall: 0,
      method: 'credit'
    });
  }

  function renderReturns() {
    const c = company();
    const history = salesHistory();
    byId('returnCompany').textContent = c.short;
    byId('returnHistoryTag').textContent = history.length + (history.length === 1 ? ' venta reciente' : ' ventas recientes');
    renderReturnRecent();

    byId('returnResolution').querySelectorAll('[data-return-resolution]').forEach((button) => {
      const active = button.dataset.returnResolution === state.returnResolution;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    byId('exchangeSection').hidden = state.returnResolution !== 'exchange';

    let sale = state.returnSaleId ? history.find((entry) => entry.id === state.returnSaleId) : null;
    if (!sale) {
      state.returnSaleId = null;
      state.returnQty = [];
    }

    byId('returnSaleDetail').hidden = !sale;
    byId('returnEmpty').hidden = Boolean(sale);
    byId('returnForm').hidden = !sale;
    byId('returnSuccess').hidden = !state.returnSuccess;

    if (state.returnSuccess) {
      byId('returnSuccessTitle').textContent = state.returnSuccess.title;
      byId('returnSuccessText').textContent = state.returnSuccess.text;
    }

    if (sale) {
      if (!state.returnQty.length || state.returnQty.length !== sale.lines.length) {
        state.returnQty = sale.lines.map(() => 0);
      }
      if (!state.returnReason) state.returnReason = 'defectuoso';
      if (!state.returnRefund) {
        state.returnRefund = ['cash', 'card', 'transfer'].includes(sale.method) ? sale.method : 'cash';
      }
      byId('returnReason').value = state.returnReason;
      byId('returnRefund').value = state.returnRefund;
      byId('returnRestock').checked = state.returnRestock;
      byId('returnInvoiceNote').hidden = !sale.invoiced;
      byId('returnInvoiceText').textContent = state.returnResolution === 'exchange'
        ? 'Ticket facturado: el valor devuelto se documenta con nota de crédito y se emite el CFDI del cambio.'
        : 'Ticket facturado: se generará una nota de crédito por el importe devuelto.';
      if (state.returnResolution === 'exchange') {
        if (byId('exchangeSearch').value !== state.exchangeSearch) {
          byId('exchangeSearch').value = state.exchangeSearch;
        }
        renderExchangePicker();
        renderExchangeLines();
      }
      renderReturnSale(sale);
      updateReturnSummary(sale);
    } else {
      byId('returnRefundField').hidden = false;
    }
  }

  function exchangeLines() {
    return state.exchangeCart
      .map((entry) => {
        const product = productById(entry.id);
        return product ? { product, qty: entry.qty } : null;
      })
      .filter(Boolean);
  }

  function exchangeTotal() {
    return exchangeLines().reduce((sum, entry) => sum + entry.product.price * entry.qty, 0);
  }

  function exchangeCount() {
    return state.exchangeCart.reduce((sum, entry) => sum + entry.qty, 0);
  }

  function resetExchangeSelection() {
    state.exchangeCart = [];
    state.exchangeSearch = '';
    if (byId('exchangeSearch')) byId('exchangeSearch').value = '';
  }

  function renderExchangePicker() {
    const query = normalize(state.exchangeSearch);
    const matches = products().filter((product) => {
      if (product.service) return false;
      return !query || normalize(product.name + ' ' + product.sku + ' ' + product.family).includes(query);
    });

    byId('exchangeProducts').innerHTML = matches.length ? matches.map((product) => {
      const inCart = state.exchangeCart.find((entry) => entry.id === product.id);
      const selected = inCart ? inCart.qty : 0;
      const onHand = stockFor(product, activeBranch());
      const available = Math.max(0, onHand - selected);
      const disabled = available === 0;
      const stockLabel = onHand === 0
        ? 'Agotado'
        : (available === onHand ? onHand + ' en stock' : available + ' de ' + onHand + ' disponibles');
      return '<button class="exchange-product" type="button" data-exchange-add="' + product.id + '"' + (disabled ? ' disabled' : '') + '>' +
        '<span class="exchange-product-info"><strong>' + escapeHtml(product.name) + '</strong><span>' + escapeHtml(product.sku) + ', ' + stockLabel + '</span></span>' +
        '<b class="exchange-product-price">' + money(product.price) + '</b>' +
        '<svg aria-hidden="true"><use href="#i-plus"/></svg>' +
      '</button>';
    }).join('') : '<div class="exchange-products-empty">Sin productos que coincidan. Prueba otro nombre o SKU.</div>';
  }

  function renderExchangeLines() {
    const lines = exchangeLines();
    byId('exchangeLines').innerHTML = lines.length ? lines.map((entry) => {
      return '<div class="exchange-line">' +
        '<div class="exchange-line-info"><strong>' + escapeHtml(entry.product.name) + '</strong><span>' +
          entry.qty + ' × ' + money(entry.product.price) + ' = ' + money(entry.product.price * entry.qty) +
        '</span></div>' +
        '<span class="return-qty">' +
          '<button type="button" data-exchange-act="dec" data-exchange-id="' + entry.product.id + '" aria-label="Quitar una pieza"><svg aria-hidden="true"><use href="#i-minus"/></svg></button>' +
          '<span>' + entry.qty + '</span>' +
          '<button type="button" data-exchange-act="inc" data-exchange-id="' + entry.product.id + '" aria-label="Agregar una pieza"' + (entry.qty >= stockFor(entry.product, activeBranch()) ? ' disabled' : '') + '><svg aria-hidden="true"><use href="#i-plus"/></svg></button>' +
        '</span>' +
      '</div>';
    }).join('') : '<div class="exchange-empty">Busca y agrega la mercancía que se entregará al cliente.</div>';
  }

  function addExchangeProduct(productId) {
    const product = productById(productId);
    if (!product || product.service) return;
    let entry = state.exchangeCart.find((item) => item.id === productId);
    if (!entry) {
      entry = { id: productId, qty: 0 };
      state.exchangeCart.push(entry);
    }
    if (entry.qty >= stockFor(product, activeBranch())) {
      showToast('Sin stock disponible de ' + product.name + ' para el cambio.', 'warn');
      return;
    }
    entry.qty += 1;
    state.returnSuccess = null;
    byId('returnSuccess').hidden = true;
    renderExchangePicker();
    renderExchangeLines();
    const sale = salesHistory().find((item) => item.id === state.returnSaleId);
    if (sale) updateReturnSummary(sale);
  }

  function changeExchangeQty(productId, delta) {
    const entry = state.exchangeCart.find((item) => item.id === productId);
    const product = productById(productId);
    if (!entry || !product) return;
    const next = Math.min(stockFor(product, activeBranch()), Math.max(0, entry.qty + delta));
    if (next === 0) {
      state.exchangeCart = state.exchangeCart.filter((item) => item.id !== productId);
    } else {
      entry.qty = next;
    }
    state.returnSuccess = null;
    byId('returnSuccess').hidden = true;
    renderExchangePicker();
    renderExchangeLines();
    const sale = salesHistory().find((item) => item.id === state.returnSaleId);
    if (sale) updateReturnSummary(sale);
  }

  function renderReturnRecent() {
    const history = salesHistory();
    byId('returnRecentList').innerHTML = history.length ? history.map((sale) => {
      const active = sale.id === state.returnSaleId ? ' is-active' : '';
      return '<button class="return-recent-item' + active + '" data-return-sale="' + sale.id + '">' +
        '<span class="return-recent-id">' + sale.id + '</span>' +
        '<span class="return-recent-client">' + escapeHtml(sale.customer) + ', ' + sale.time + '</span>' +
        (sale.invoiced ? '<span class="tag info">Facturado</span>' : '') +
        '<strong>' + money(sale.total) + '</strong>' +
      '</button>';
    }).join('') : '<p class="empty-line">Sin ventas recientes en esta sucursal.</p>';
  }

  function renderReturnSale(sale) {
    const rows = sale.lines.map((line, index) => {
      const available = line.qty - line.returned;
      const selected = state.returnQty[index] || 0;
      return '<div class="return-line' + (available === 0 ? ' is-full' : '') + '">' +
        '<div class="return-line-main"><strong>' + escapeHtml(line.name) + '</strong><span>' +
          escapeHtml(line.sku) + ', ' + money(line.price) + '. ' +
          (available === 0 ? 'Devuelto por completo' : available + ' de ' + line.qty + ' disponibles') +
        '</span></div>' +
        '<span class="return-qty">' +
          '<button data-return-act="dec" data-index="' + index + '" aria-label="Quitar una pieza"' + (selected <= 0 ? ' disabled' : '') + '><svg aria-hidden="true"><use href="#i-minus"/></svg></button>' +
          '<span>' + selected + '</span>' +
          '<button data-return-act="inc" data-index="' + index + '" aria-label="Agregar una pieza"' + (selected >= available ? ' disabled' : '') + '><svg aria-hidden="true"><use href="#i-plus"/></svg></button>' +
        '</span>' +
      '</div>';
    }).join('');

    byId('returnSaleDetail').innerHTML =
      '<div class="return-sale-head">' +
        '<div class="return-sale-id"><strong>' + sale.id + '</strong><span>' + sale.time + ', ' + escapeHtml(sale.methodLabel) + '</span></div>' +
        '<div class="return-sale-client"><strong>' + escapeHtml(sale.customer) + '</strong><span>' + (sale.rfc ? escapeHtml(sale.rfc) : 'Sin RFC') + '</span></div>' +
        '<div class="return-sale-tags">' +
          '<span class="tag ' + (sale.invoiced ? 'info' : 'muted') + '">' + (sale.invoiced ? 'CFDI emitido' : 'Ticket sin factura') + '</span>' +
          '<span class="tag">' + money(sale.total) + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="return-lines">' + rows + '</div>';
  }

  function openReturnSale(id) {
    const sale = salesHistory().find((entry) => entry.id === id);
    if (!sale) {
      showToast('No se encontró el ticket ' + id + ' en la sucursal activa.', 'warn');
      return;
    }
    state.returnSaleId = sale.id;
    state.returnQty = sale.lines.map(() => 0);
    state.returnReason = 'defectuoso';
    state.returnResolution = 'refund';
    state.returnRefund = ['cash', 'card', 'transfer'].includes(sale.method) ? sale.method : 'cash';
    state.returnRestock = true;
    state.returnSuccess = null;
    resetExchangeSelection();
    byId('returnNotFound').hidden = true;
    renderReturns();
  }

  function searchReturnSale() {
    const query = byId('returnSearch').value.trim().toUpperCase();
    if (!query) {
      showToast('Escribe el folio del ticket que quieres devolver.', 'warn');
      byId('returnSearch').focus();
      return;
    }
    const sale = salesHistory().find((entry) => entry.id.toUpperCase() === query);
    if (!sale) {
      state.returnSaleId = null;
      state.returnQty = [];
      state.returnResolution = 'refund';
      state.returnSuccess = null;
      resetExchangeSelection();
      renderReturns();
      byId('returnNotFound').hidden = false;
      return;
    }
    openReturnSale(sale.id);
  }

  function returnSelectedLines(sale) {
    return sale.lines.map((line, index) => ({
      line,
      qty: state.returnQty[index] || 0
    })).filter((entry) => entry.qty > 0);
  }

  function returnSelectedTotal(sale) {
    return returnSelectedLines(sale).reduce((sum, entry) => sum + entry.qty * entry.line.price, 0);
  }

  function returnSelectedPieces(sale) {
    return returnSelectedLines(sale).reduce((sum, entry) => sum + entry.qty, 0);
  }

  function updateReturnSummary(sale) {
    const total = returnSelectedTotal(sale);
    const pieces = returnSelectedPieces(sale);
    const exchangeMode = state.returnResolution === 'exchange';
    const exchangeValue = exchangeMode ? exchangeTotal() : 0;
    const exchangePieces = exchangeMode ? exchangeCount() : 0;
    const difference = exchangeValue - total;

    byId('returnPieces').textContent = String(pieces);
    byId('exchangeSection').hidden = !exchangeMode;

    let totalLabel = 'Total a reembolsar';
    let totalAmount = total;
    let refundLabel = 'Forma de reembolso';
    let showRefund = true;

    if (exchangeMode) {
      byId('returnValue').textContent = money(total);
      byId('exchangeValue').textContent = money(exchangeValue);
      byId('exchangeCount').textContent = exchangePieces + (exchangePieces === 1 ? ' pieza' : ' piezas');
      showRefund = exchangePieces > 0 && difference !== 0;
      if (exchangePieces === 0) {
        totalLabel = 'Sin mercancía de cambio';
        totalAmount = 0;
      } else if (difference > 0) {
        totalLabel = 'Diferencia a cobrar';
        totalAmount = difference;
        refundLabel = 'Forma de pago de la diferencia';
      } else if (difference < 0) {
        totalLabel = 'Diferencia a devolver';
        totalAmount = -difference;
        refundLabel = 'Forma de devolución de la diferencia';
      } else {
        totalLabel = 'Cambio equivalente';
        totalAmount = 0;
      }
    }

    byId('returnTotalLabel').textContent = totalLabel;
    byId('returnTotal').textContent = money(totalAmount);
    byId('returnRefundLabel').textContent = refundLabel;
    byId('returnRefundField').hidden = !showRefund;
    byId('registerReturn').textContent = exchangeMode ? 'Registrar cambio' : 'Registrar devolución';
    byId('registerReturn').disabled = pieces === 0 || (exchangeMode && exchangePieces === 0);
    byId('returnQueueNote').textContent = exchangeMode
      ? 'El cambio queda en cola de sincronización y requiere el PIN de gerente.'
      : 'La devolución queda en cola de sincronización y requiere el PIN de gerente.';
  }

  function changeReturnQty(index, delta) {
    const sale = salesHistory().find((entry) => entry.id === state.returnSaleId);
    if (!sale) return;
    const line = sale.lines[index];
    if (!line) return;
    const max = line.qty - line.returned;
    const next = Math.min(max, Math.max(0, (state.returnQty[index] || 0) + delta));
    state.returnQty[index] = next;
    state.returnSuccess = null;
    byId('returnSuccess').hidden = true;
    renderReturnSale(sale);
    updateReturnSummary(sale);
  }

  function openReturnAuth() {
    const sale = salesHistory().find((entry) => entry.id === state.returnSaleId);
    if (!sale) return;
    const total = returnSelectedTotal(sale);
    const pieces = returnSelectedPieces(sale);
    const exchangeMode = state.returnResolution === 'exchange';
    const exchangeValue = exchangeMode ? exchangeTotal() : 0;
    const exchangePieces = exchangeMode ? exchangeCount() : 0;
    const difference = exchangeValue - total;
    if (!pieces || !total) {
      showToast('Selecciona al menos una pieza para devolver.', 'warn');
      return;
    }
    if (exchangeMode && exchangePieces === 0) {
      showToast('Agrega al menos una pieza de cambio para continuar.', 'warn');
      return;
    }
    state.returnReason = byId('returnReason').value;
    state.returnRefund = byId('returnRefund').value;
    state.returnRestock = byId('returnRestock').checked;

    byId('returnAuthTitle').textContent = exchangeMode ? 'Autorizar cambio' : 'Autorizar devolución';
    byId('returnAuthSummary').textContent = exchangeMode
      ? sale.id + ', devolución ' + money(total) + ' por cambio ' + money(exchangeValue)
      : sale.id + ', ' + money(total);
    byId('returnAuthReturned').textContent = money(total);
    byId('returnAuthPieces').textContent = pieces + (pieces === 1 ? ' pieza' : ' piezas');
    byId('returnAuthExchange').textContent = money(exchangeValue);
    byId('returnAuthExchangePieces').textContent = exchangePieces + (exchangePieces === 1 ? ' pieza' : ' piezas');

    if (exchangeMode) {
      if (difference > 0) {
        byId('returnAuthBalanceLabel').textContent = 'Diferencia a cobrar';
        byId('returnAuthAmount').textContent = money(difference);
        byId('returnAuthSettlement').textContent = paymentMethodLabel(state.returnRefund);
      } else if (difference < 0) {
        byId('returnAuthBalanceLabel').textContent = 'Diferencia a devolver';
        byId('returnAuthAmount').textContent = money(-difference);
        byId('returnAuthSettlement').textContent = paymentMethodLabel(state.returnRefund);
      } else {
        byId('returnAuthBalanceLabel').textContent = 'Sin diferencia';
        byId('returnAuthAmount').textContent = money(0);
        byId('returnAuthSettlement').textContent = 'Cambio equivalente';
      }
    } else {
      byId('returnAuthBalanceLabel').textContent = 'Reembolso';
      byId('returnAuthAmount').textContent = money(total);
      byId('returnAuthSettlement').textContent = paymentMethodLabel(state.returnRefund);
    }

    byId('returnAuthInventoryText').textContent = exchangeMode
      ? (state.returnRestock
        ? 'Se reintegra la pieza devuelta y se descuenta la mercancía de cambio del inventario.'
        : 'La pieza devuelta no se reintegra; la mercancía de cambio sí descuenta inventario.')
      : (state.returnRestock
        ? 'La pieza devuelta se reintegra al inventario.'
        : 'La pieza devuelta no se reintegra al inventario.');
    byId('returnAuthDemoNote').textContent = 'Demo: usa el PIN 1234 para autorizar ' + (exchangeMode ? 'el cambio.' : 'la devolución.');
    byId('confirmReturnAuth').textContent = exchangeMode ? 'Registrar cambio' : 'Registrar devolución';
    byId('returnManagerPin').value = '';
    openModal('returnAuthModal', 'returnManagerPin');
  }

  function confirmReturnAuth() {
    if (byId('returnManagerPin').value !== '1234') {
      showToast('PIN incorrecto. Usa 1234 en esta demostración.', 'error');
      byId('returnManagerPin').focus();
      return;
    }
    const sale = salesHistory().find((entry) => entry.id === state.returnSaleId);
    if (!sale) {
      closeModal('returnAuthModal');
      return;
    }
    const lines = returnSelectedLines(sale);
    const total = returnSelectedTotal(sale);
    const pieces = returnSelectedPieces(sale);
    const exchangeMode = state.returnResolution === 'exchange';
    const exchangeItems = exchangeMode ? exchangeLines() : [];
    const exchangeValue = exchangeMode ? exchangeTotal() : 0;
    const exchangePieces = exchangeMode ? exchangeCount() : 0;
    const difference = exchangeValue - total;
    if (!pieces) {
      closeModal('returnAuthModal');
      showToast('La devolución ya no tiene piezas seleccionadas.', 'warn');
      return;
    }
    if (exchangeMode && !exchangeItems.length) {
      closeModal('returnAuthModal');
      showToast('El cambio ya no tiene mercancía seleccionada.', 'warn');
      return;
    }

    const number = state.returnSeq[branchKey()];
    const id = 'DV-' + String(number).padStart(4, '0');
    const settlementMethod = exchangeMode && difference === 0 ? null : state.returnRefund;
    const methodLabel = settlementMethod ? paymentMethodLabel(settlementMethod) : null;
    const reasonLabels = {
      defectuoso: 'Producto defectuoso',
      incorrecto: 'Talla o modelo incorrecto',
      cambio: 'Cliente cambió de opinión',
      incompleto: 'Pedido incompleto',
      otro: 'Otro motivo'
    };

    state.returnSeq[branchKey()] = number + 1;
    state.returns[branchKey()].push({
      id,
      saleId: sale.id,
      customer: sale.customer,
      total,
      pieces,
      method: settlementMethod,
      methodLabel,
      resolution: exchangeMode ? 'exchange' : 'refund',
      exchangeTotal: exchangeValue,
      exchangePieces,
      difference: exchangeMode ? difference : 0,
      exchangeLines: exchangeItems.map((entry) => ({
        productId: entry.product.id,
        sku: entry.product.sku,
        name: entry.product.name,
        qty: entry.qty,
        price: entry.product.price
      })),
      reason: state.returnReason,
      reasonLabel: reasonLabels[state.returnReason] || 'Otro motivo',
      restock: state.returnRestock,
      invoiced: sale.invoiced,
      creditNote: sale.invoiced,
      createdAt: new Date().toISOString()
    });

    lines.forEach((entry) => {
      const line = sale.lines.find((saleLine) => saleLine === entry.line);
      if (line) line.returned += entry.qty;
      const product = productById(entry.line.productId);
      if (state.returnRestock && product && !product.service) {
        adjustStock(product.id, activeBranch(), entry.qty);
      }
    });
    exchangeItems.forEach((entry) => {
      if (!entry.product.service) {
        adjustStock(entry.product.id, activeBranch(), -entry.qty);
      }
    });

    if (!exchangeMode) {
      if (state.returnRefund === 'cash') {
        currentShift().cashRefunds = (currentShift().cashRefunds || 0) + total;
      }
    } else if (settlementMethod === 'cash') {
      if (difference > 0) {
        currentShift().cashSales += difference;
      } else if (difference < 0) {
        currentShift().cashRefunds = (currentShift().cashRefunds || 0) - difference;
      }
    } else if (settlementMethod === 'card' && difference > 0) {
      currentShift().cardSales += difference;
    } else if (settlementMethod === 'transfer' && difference > 0) {
      currentShift().transferSales += difference;
    }

    if (exchangeMode) {
      reportAddRevenue(difference);
      if (settlementMethod && difference !== 0) reportAddPayment(settlementMethod, difference);
    } else {
      reportAddRevenue(-total);
      reportAddPayment(settlementMethod, -total);
    }

    if (!state.online) state.pending += 1;
    state.returnQty = sale.lines.map(() => 0);

    const piecesLabel = pieces + (pieces === 1 ? ' pieza' : ' piezas');
    const exchangePiecesLabel = exchangePieces + (exchangePieces === 1 ? ' pieza' : ' piezas');
    const inventoryText = exchangeMode
      ? (state.returnRestock
        ? 'Inventario actualizado: se reintegró la pieza devuelta y se descontó la mercancía de cambio.'
        : 'La pieza devuelta no se reintegró; la mercancía de cambio se descontó del inventario.')
      : (state.returnRestock ? 'Inventario reintegrado.' : 'No se reintegró inventario.');
    let text;
    if (!exchangeMode) {
      text = sale.customer + ', ' + piecesLabel + ' por ' + money(total) + ' en ' + methodLabel + '. ' + inventoryText;
    } else {
      text = sale.customer + ', devolución de ' + piecesLabel + ' por ' + money(total) +
        ' y cambio de ' + exchangePiecesLabel + ' por ' + money(exchangeValue) + '. ';
      if (difference > 0) {
        text += 'El cliente pagó ' + money(difference) + ' de diferencia en ' + methodLabel + '. ';
      } else if (difference < 0) {
        text += 'Se devolvieron ' + money(-difference) + ' de diferencia en ' + methodLabel + '. ';
      } else {
        text += 'Cambio equivalente, sin diferencia. ';
      }
      text += inventoryText;
    }
    if (sale.invoiced) text += ' Nota de crédito generada para el CFDI.';

    state.returnSuccess = {
      id,
      total,
      title: exchangeMode ? 'Cambio ' + id + ' registrado' : 'Devolución ' + id + ' registrada',
      text
    };
    state.returnResolution = 'refund';
    resetExchangeSelection();

    closeModal('returnAuthModal');
    renderReturns();
    renderProducts();
    renderInventory();
    renderShift();
    renderReports();
    renderConnection();
    if (!exchangeMode) {
      showToast('Devolución ' + id + ' autorizada por ' + money(total) + '.');
    } else if (difference > 0) {
      showToast('Cambio ' + id + ' registrado. Se cobraron ' + money(difference) + ' de diferencia.');
    } else if (difference < 0) {
      showToast('Cambio ' + id + ' registrado. Se devolvieron ' + money(-difference) + ' de diferencia.');
    } else {
      showToast('Cambio ' + id + ' registrado sin diferencia.');
    }
  }

  function paymentDateLabel(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('es-MX', {
      day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false
    }).format(date);
  }

  function paymentStatus(balance, dueDate) {
    if (balance <= 0) return 'settled';
    if (!dueDate) return 'open';
    const due = new Date(dueDate + 'T12:00:00');
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return due < today ? 'overdue' : 'open';
  }

  function paymentAccounts() {
    const layawayAccounts = (state.layaways[branchKey()] || []).map((entry) => {
      const total = entry.total || 0;
      const balance = Math.max(0, Math.min(total, entry.balance || 0));
      const paid = Math.max(0, total - balance);
      return {
        type: 'layaway',
        id: entry.id,
        key: 'layaway:' + entry.id,
        customer: entry.customerName,
        customerId: entry.customerId || '',
        total,
        paid,
        balance,
        dueDate: entry.dueDate || '',
        reference: 'Apartado',
        createdAt: entry.createdAt || '',
        status: paymentStatus(balance, entry.dueDate)
      };
    });

    const creditAccounts = salesHistory().filter((sale) => sale.method === 'credit').map((sale) => {
      const total = sale.total || 0;
      const rawBalance = typeof sale.creditBalance === 'number' ? sale.creditBalance : total;
      const balance = Math.max(0, Math.min(total, rawBalance));
      const paid = Math.max(0, total - balance);
      return {
        type: 'credit',
        id: sale.id,
        key: 'credit:' + sale.id,
        customer: sale.customer,
        customerId: sale.customerId || '',
        total,
        paid,
        balance,
        dueDate: sale.creditDue || '',
        reference: sale.methodLabel || 'Crédito',
        createdAt: sale.createdAt || '',
        status: paymentStatus(balance, sale.creditDue)
      };
    });

    const order = { overdue: 0, open: 1, settled: 2 };
    return layawayAccounts.concat(creditAccounts).sort((a, b) => {
      if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
      if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      if (a.dueDate && !b.dueDate) return -1;
      if (!a.dueDate && b.dueDate) return 1;
      return a.id.localeCompare(b.id);
    });
  }

  let paymentCustomerActiveIndex = -1;

  function paymentCustomerKey(account) {
    return account.customerId || 'name:' + normalize(account.customer);
  }

  function paymentCustomerRecord(customer) {
    if (!customer) return null;
    return company().customers.find((record) => record.id === customer.customerId || record.name === customer.name) || null;
  }

  function paymentCustomerInitials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean).slice(0, 2);
    return parts.map((part) => part[0].toUpperCase()).join('') || 'CL';
  }

  function paymentCustomers() {
    const grouped = new Map();
    paymentAccounts().filter((account) => account.balance > 0).forEach((account) => {
      const key = paymentCustomerKey(account);
      let customer = grouped.get(key);
      if (!customer) {
        customer = {
          key,
          customerId: account.customerId || '',
          name: account.customer,
          accounts: [],
          total: 0,
          paid: 0,
          balance: 0
        };
        grouped.set(key, customer);
      }
      customer.accounts.push(account);
      customer.total += account.total;
      customer.paid += account.paid;
      customer.balance += account.balance;
    });
    grouped.forEach((customer) => {
      customer.accounts.sort((a, b) => {
        const dueA = a.dueDate || '9999-12-31';
        const dueB = b.dueDate || '9999-12-31';
        return dueA.localeCompare(dueB) || String(a.createdAt).localeCompare(String(b.createdAt)) || a.id.localeCompare(b.id);
      });
    });
    return Array.from(grouped.values()).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }

  function paymentCustomerByKey(key) {
    return paymentCustomers().find((customer) => customer.key === key) || null;
  }

  function paymentAccountByKey(key) {
    return paymentAccounts().find((account) => account.key === key) || null;
  }

  function paymentDraftCustomer() {
    if (!state.paymentDraft) return null;
    return paymentCustomerByKey(state.paymentDraft.customerKey);
  }

  function paymentStoredAllocations(payment) {
    if (Array.isArray(payment.allocations) && payment.allocations.length) return payment.allocations;
    if (payment.type && payment.targetId) {
      return [{
        type: payment.type,
        targetId: payment.targetId,
        amount: payment.amount,
        balanceBefore: payment.balanceBefore,
        balanceAfter: payment.balanceAfter
      }];
    }
    return [];
  }

  function paymentTargetsLabel(payment) {
    const ids = paymentStoredAllocations(payment).map((allocation) => allocation.targetId).filter(Boolean);
    if (!ids.length) return payment.targetId || 'Sin factura aplicada';
    if (ids.length <= 3) return ids.join(', ');
    return ids.slice(0, 3).join(', ') + ' +' + (ids.length - 3);
  }

  function paymentIsStamped(payment) {
    return payment.stampStatus === 'stamped';
  }

  function paymentById(paymentId) {
    return (state.payments[branchKey()] || []).find((payment) => payment.id === paymentId) || null;
  }

  function paymentDueTag(account) {
    if (account.status === 'settled') {
      return '<span class="tag ok">' + (account.type === 'layaway' ? 'Liquidado' : 'Pagado') + '</span>';
    }
    if (!account.dueDate) return '';
    const due = new Date(account.dueDate + 'T12:00:00');
    due.setHours(0, 0, 0, 0);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const days = Math.round((due - today) / 86400000);
    if (days < 0) return '<span class="tag danger">Vencido</span>';
    if (days === 0) return '<span class="tag warn">Vence hoy</span>';
    if (days <= 7) return '<span class="tag warn">Vence en ' + days + ' d</span>';
    return '<span class="tag">Vence ' + shortDate(account.dueDate) + '</span>';
  }

  function renderPayments() {
    const c = company();
    byId('paymentCompany').textContent = c.short;

    const accounts = paymentAccounts();
    const active = accounts.filter((account) => account.balance > 0);
    const layawayActive = active.filter((account) => account.type === 'layaway');
    const creditActive = active.filter((account) => account.type === 'credit');
    const outstanding = active.reduce((sum, account) => sum + account.balance, 0);
    const layawayBalance = layawayActive.reduce((sum, account) => sum + account.balance, 0);
    const creditBalance = creditActive.reduce((sum, account) => sum + account.balance, 0);
    const todayKey = new Date().toDateString();
    const todayPayments = (state.payments[branchKey()] || []).filter((payment) => new Date(payment.createdAt).toDateString() === todayKey);
    const collected = todayPayments.reduce((sum, payment) => sum + payment.amount, 0);

    byId('paymentOutstanding').textContent = money(outstanding);
    byId('paymentOutstandingMeta').textContent = active.length + (active.length === 1 ? ' cuenta activa' : ' cuentas activas');
    byId('paymentLayawayBalance').textContent = money(layawayBalance);
    byId('paymentLayawayMeta').textContent = layawayActive.length + (layawayActive.length === 1 ? ' apartado activo' : ' apartados activos');
    byId('paymentCreditBalance').textContent = money(creditBalance);
    byId('paymentCreditMeta').textContent = creditActive.length + (creditActive.length === 1 ? ' venta abierta' : ' ventas abiertas');
    byId('paymentCollected').textContent = money(collected);
    byId('paymentCollectedMeta').textContent = todayPayments.length + (todayPayments.length === 1 ? ' pago registrado' : ' pagos registrados');

    const navBadge = byId('navPaymentsDue');
    navBadge.textContent = String(active.length);
    navBadge.hidden = active.length === 0;

    byId('paymentFilter').querySelectorAll('[data-payment-filter]').forEach((button) => {
      button.classList.toggle('is-active', button.dataset.paymentFilter === state.paymentFilter);
    });
    if (byId('paymentSearch').value !== state.paymentSearch) {
      byId('paymentSearch').value = state.paymentSearch;
    }

    const query = normalize(state.paymentSearch);
    const filtered = accounts.filter((account) => {
      const typeMatch = state.paymentFilter === 'all' || account.type === state.paymentFilter;
      const queryMatch = !query || normalize(account.id + ' ' + account.customer + ' ' + account.reference).includes(query);
      return typeMatch && queryMatch;
    });

    byId('paymentList').innerHTML = filtered.length ? filtered.map((account) => {
      const percent = account.total ? Math.min(100, Math.round((account.paid / account.total) * 100)) : 0;
      const settled = account.status === 'settled';
      const typeTag = account.type === 'layaway'
        ? '<span class="tag info">Apartado</span>'
        : '<span class="tag">Crédito</span>';
      const action = settled
        ? (account.type === 'layaway' ? 'Liquidado' : 'Pagado')
        : (account.type === 'layaway' ? 'Registrar abono' : 'Cobrar crédito');
      return '<article class="payment-account' + (settled ? ' is-settled' : '') + '">' +
        '<div class="payment-account-head">' +
          '<div class="payment-account-id"><span class="payment-folio">' + account.id + '</span>' + typeTag + paymentDueTag(account) + '</div>' +
        '</div>' +
        '<div class="payment-account-main"><strong>' + escapeHtml(account.customer) + '</strong><span>Abonado ' + money(account.paid) + ' de ' + money(account.total) + '</span></div>' +
        '<div class="payment-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + percent + '"><span style="width:' + percent + '%"></span></div>' +
        '<div class="payment-account-foot">' +
          '<div class="payment-account-balance"><span>Saldo</span><strong>' + money(account.balance) + '</strong></div>' +
          '<button class="btn ' + (settled ? 'btn-outline' : 'btn-primary') + ' btn-sm" data-payment-target="' + account.type + ':' + account.id + '"' + (settled ? ' disabled' : '') + '>' + action + '</button>' +
        '</div>' +
      '</article>';
    }).join('') : '<div class="payment-empty">' +
      '<svg aria-hidden="true"><use href="#i-cash"/></svg>' +
      '<strong>' + (accounts.length ? 'Sin cuentas que coincidan' : 'Sin cuentas por cobrar') + '</strong>' +
      '<span>' + (accounts.length ? 'Ajusta el filtro o la búsqueda para ver otras cuentas.' : 'Los apartados y las ventas a crédito de esta empresa aparecerán aquí.') + '</span>' +
    '</div>';

    const recent = (state.payments[branchKey()] || [])
      .slice()
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 6);
    byId('paymentRecent').innerHTML = recent.length ? recent.map((payment) => {
      const stamped = paymentIsStamped(payment);
      const unapplied = payment.unapplied || 0;
      return '<button class="payment-recent-item" type="button" data-payment-detail="' + payment.id + '">' +
        '<div class="payment-recent-main"><strong>+' + money(payment.amount) + '</strong><span>' + escapeHtml(payment.customerName) + '<br>' + escapeHtml(paymentTargetsLabel(payment)) + ', ' + payment.methodLabel + '</span></div>' +
        '<div class="payment-recent-meta"><span>' + payment.id + '</span><span>' + paymentDateLabel(payment.createdAt) + '</span></div>' +
        '<div class="payment-recent-tags"><span class="tag ' + (stamped ? 'ok' : 'warn') + '">' + (stamped ? 'Timbrado' : 'Por timbrar') + '</span>' +
          (unapplied > 0 ? '<span class="tag muted">Sin aplicar ' + money(unapplied) + '</span>' : '') +
        '</div>' +
      '</button>';
    }).join('') : '<div class="payment-recent-empty">Aún no hay abonos ni liquidaciones registrados en esta sucursal.</div>';
  }

  function paymentSelectedAccounts(customer, selected) {
    if (!customer) return [];
    return customer.accounts.filter((account) => selected[account.key]);
  }

  function openNewPayment() {
    if (!currentShift().open) {
      showToast('Abre un turno antes de registrar cobros.', 'warn');
      switchView('turno');
      return;
    }
    if (!paymentCustomers().length) {
      showToast('No hay facturas abiertas para cobrar en esta sucursal.', 'warn');
      return;
    }
    openPaymentModal('');
  }

  function openAccountPayment(type, id) {
    if (!currentShift().open) {
      showToast('Abre un turno antes de registrar cobros.', 'warn');
      switchView('turno');
      return;
    }
    const account = paymentAccountByKey(type + ':' + id);
    if (!account || account.balance <= 0) {
      renderPayments();
      showToast('La cuenta ya no tiene saldo pendiente.', 'warn');
      return;
    }
    openPaymentModal(paymentCustomerKey(account), account.key);
  }

  function paymentCardDetails() {
    const method = byId('paymentMethod').value;
    const bank = byId('paymentBank').value;
    const reference = byId('paymentCardReference').value.trim();
    const bankOption = byId('paymentBank').selectedOptions[0];
    const bankLabel = bank && bankOption ? bankOption.textContent.trim() : '';
    const required = method === 'card';
    let message = '';
    if (required) {
      if (!bank && !reference) message = 'Selecciona el banco emisor y captura la referencia de la terminal.';
      else if (!bank) message = 'Selecciona el banco emisor de la tarjeta.';
      else if (!reference) message = 'Captura la referencia de la terminal.';
    }
    return {
      method,
      bank,
      bankLabel,
      reference,
      required,
      valid: !required || (!!bank && !!reference),
      message
    };
  }

  function resetPaymentCardFields() {
    byId('paymentBank').value = '';
    byId('paymentCardReference').value = '';
    byId('paymentCardFields').hidden = byId('paymentMethod').value !== 'card';
  }

  function handlePaymentMethodChange() {
    const isCard = byId('paymentMethod').value === 'card';
    byId('paymentCardFields').hidden = !isCard;
    if (!isCard) {
      byId('paymentBank').value = '';
      byId('paymentCardReference').value = '';
    } else {
      setTimeout(() => byId('paymentBank').focus(), 30);
    }
    updatePaymentSummary();
  }

  function openPaymentModal(customerKey, accountKey) {
    const customer = customerKey ? paymentCustomerByKey(customerKey) : null;
    const selected = {};
    if (customer) {
      if (accountKey) {
        const account = customer.accounts.find((entry) => entry.key === accountKey);
        if (account) selected[account.key] = true;
      }
      if (!Object.keys(selected).length) {
        customer.accounts.forEach((account) => {
          selected[account.key] = true;
        });
      }
    }
    state.paymentDraft = {
      customerKey: customer ? customer.key : '',
      selected,
      allocations: {},
      auto: true
    };
    byId('paymentCustomer').value = customer ? customer.name : '';
    byId('paymentCustomerClear').hidden = !customer;
    byId('paymentCustomerResults').hidden = true;
    byId('paymentCustomerResults').innerHTML = '';
    byId('paymentCustomer').setAttribute('aria-expanded', 'false');
    byId('paymentCustomer').removeAttribute('aria-activedescendant');
    paymentCustomerActiveIndex = -1;
    byId('paymentMethod').value = 'cash';
    byId('paymentNote').value = '';
    resetPaymentCardFields();
    byId('paymentModalTitle').textContent = 'Registrar pago';
    byId('paymentModalSub').textContent = customer
      ? 'Aplica el pago a una o varias facturas de ' + customer.name + '.'
      : 'Selecciona un cliente y aplica el pago a sus facturas.';
    const initialAccounts = customer ? paymentSelectedAccounts(customer, selected) : [];
    const initialTotal = initialAccounts.reduce((sum, account) => sum + account.balance, 0);
    byId('paymentAmount').value = initialTotal ? (initialTotal / 100).toFixed(2) : '';
    state.paymentDraft.allocations = {};
    renderPaymentCustomerSummary();
    renderPaymentInvoiceList();
    renderPaymentQuick();
    if (customer) distributePaymentDraft(initialTotal);
    else updatePaymentSummary();
    openModal('paymentModal', customer ? 'paymentAmount' : 'paymentCustomer');
    if (customer) {
      setTimeout(() => {
        const input = byId('paymentAmount');
        if (input) input.select();
      }, 40);
    }
  }

  function renderPaymentCustomerSummary() {
    const customer = paymentDraftCustomer();
    const selected = customer ? paymentSelectedAccounts(customer, state.paymentDraft.selected) : [];
    byId('paymentTargetType').className = 'tag info';
    byId('paymentTargetType').textContent = customer
      ? selected.length + (selected.length === 1 ? ' factura' : ' facturas')
      : 'Cobranza';
    byId('paymentTargetCustomer').textContent = customer ? customer.name : 'Selecciona un cliente';
    const customerRecord = paymentCustomerRecord(customer);
    byId('paymentTargetMeta').textContent = customer
      ? (customerRecord && customerRecord.rfc ? customerRecord.rfc + ' · ' : '') + branchLabel()
      : 'Pago multi-factura';
    byId('paymentTargetTotal').textContent = money(selected.reduce((sum, account) => sum + account.total, 0));
    byId('paymentTargetPaid').textContent = money(selected.reduce((sum, account) => sum + account.paid, 0));
    byId('paymentTargetBalance').textContent = money(selected.reduce((sum, account) => sum + account.balance, 0));
  }

  function renderPaymentQuick() {
    const customer = paymentDraftCustomer();
    const selected = customer ? paymentSelectedAccounts(customer, state.paymentDraft.selected) : [];
    const base = selected.reduce((sum, account) => sum + account.balance, 0);
    if (!base) {
      byId('paymentQuick').innerHTML = '';
      return;
    }
    const quickAmounts = [
      { label: '25%', value: Math.round(base * 0.25) },
      { label: '50%', value: Math.round(base * 0.5) },
      { label: 'Total', value: base }
    ].filter((entry) => entry.value > 0);
    byId('paymentQuick').innerHTML = quickAmounts.map((entry) => {
      return '<button type="button" data-payment-quick="' + entry.value + '">' + entry.label + '</button>';
    }).join('');
  }

  function renderPaymentInvoiceList() {
    const customer = paymentDraftCustomer();
    const list = byId('paymentInvoiceList');
    if (!customer) {
      list.innerHTML = '<div class="payment-invoice-empty">Selecciona un cliente para ver sus facturas abiertas y aplicar el pago.</div>';
      renderPaymentQuick();
      updatePaymentSummary();
      return;
    }
    list.innerHTML = customer.accounts.map((account) => {
      const selected = !!state.paymentDraft.selected[account.key];
      const allocation = state.paymentDraft.allocations[account.key] || 0;
      const typeLabel = account.type === 'layaway' ? 'Apartado' : 'Crédito';
      const meta = account.dueDate ? 'Vence ' + shortDate(account.dueDate) : account.reference;
      return '<div class="payment-invoice-row' + (selected ? '' : ' is-off') + '" data-payment-row="' + escapeHtml(account.key) + '">' +
        '<label class="payment-invoice-check">' +
          '<input type="checkbox" data-payment-select="' + escapeHtml(account.key) + '"' + (selected ? ' checked' : '') + '>' +
          '<span class="payment-invoice-main">' +
            '<span class="payment-invoice-top"><strong>' + escapeHtml(account.id) + '</strong><span class="tag' + (account.type === 'layaway' ? ' info' : '') + '">' + typeLabel + '</span>' + paymentDueTag(account) + '</span>' +
            '<span class="payment-invoice-meta">' + escapeHtml(meta) + ' · Saldo ' + money(account.balance) + '</span>' +
          '</span>' +
        '</label>' +
        '<label class="payment-invoice-amount"><span>$</span><input type="number" min="0" step="0.01" inputmode="decimal" data-payment-alloc="' + escapeHtml(account.key) + '" value="' + (allocation / 100).toFixed(2) + '"' + (selected ? '' : ' disabled') + ' aria-label="Monto a aplicar a ' + escapeHtml(account.id) + '"></label>' +
        '<button type="button" class="payment-invoice-fill" data-payment-fill="' + escapeHtml(account.key) + '">Liquidar</button>' +
      '</div>';
    }).join('');
    renderPaymentQuick();
    updatePaymentSummary();
  }

  function syncPaymentInvoiceInputs() {
    const customer = paymentDraftCustomer();
    if (!customer || !state.paymentDraft) return;
    customer.accounts.forEach((account) => {
      const selected = !!state.paymentDraft.selected[account.key];
      const allocation = state.paymentDraft.allocations[account.key] || 0;
      const row = document.querySelector('[data-payment-row="' + account.key + '"]');
      if (!row) return;
      row.classList.toggle('is-off', !selected);
      const checkbox = row.querySelector('[data-payment-select]');
      if (checkbox) checkbox.checked = selected;
      const input = row.querySelector('[data-payment-alloc]');
      if (input) {
        input.disabled = !selected;
        input.value = (allocation / 100).toFixed(2);
      }
    });
  }

  function distributePaymentDraft(overrideAmount) {
    const customer = paymentDraftCustomer();
    if (!customer || !state.paymentDraft) return;
    const amount = overrideAmount !== undefined
      ? Math.max(0, overrideAmount)
      : Math.max(0, toCents(byId('paymentAmount').value));
    const selected = paymentSelectedAccounts(customer, state.paymentDraft.selected);
    const allocations = {};
    let remaining = amount;
    selected.forEach((account) => {
      const allocation = Math.min(account.balance, remaining);
      if (allocation > 0) {
        allocations[account.key] = allocation;
        remaining -= allocation;
      }
    });
    state.paymentDraft.allocations = allocations;
    state.paymentDraft.auto = true;
    syncPaymentInvoiceInputs();
    updatePaymentSummary();
  }

  function updatePaymentSummary() {
    const customer = paymentDraftCustomer();
    const draft = state.paymentDraft;
    const amount = Math.max(0, toCents(byId('paymentAmount').value));
    const selected = customer && draft ? paymentSelectedAccounts(customer, draft.selected) : [];
    let applied = 0;
    let overBalance = false;
    selected.forEach((account) => {
      const allocation = Math.max(0, (draft && draft.allocations[account.key]) || 0);
      if (allocation > account.balance) overBalance = true;
      applied += allocation;
    });
    const overPayment = applied > amount;
    const unapplied = Math.max(0, amount - applied);
    const clientBalance = customer ? Math.max(0, customer.balance - applied) : 0;
    const confirm = byId('confirmAccountPayment');
    const selectedBalance = selected.reduce((sum, account) => sum + account.balance, 0);
    const card = paymentCardDetails();

    byId('paymentDraftTotal').textContent = money(amount);
    byId('paymentApplied').textContent = money(applied);
    byId('paymentAfter').textContent = money(unapplied);
    byId('paymentClientBalance').textContent = money(clientBalance);
    byId('paymentInvoiceSummary').textContent = customer
      ? selected.length + ' de ' + customer.accounts.length + (customer.accounts.length === 1 ? ' factura seleccionada' : ' facturas seleccionadas') + ' · ' + money(selectedBalance) + ' en saldo'
      : 'Selecciona un cliente para ver sus facturas abiertas.';

    confirm.disabled = !customer || selected.length === 0 || amount <= 0 || applied <= 0 || overBalance || overPayment || !card.valid;
    confirm.textContent = applied > 0 && applied === amount && unapplied === 0 ? 'Registrar pago y aplicar' : 'Registrar pago';
    if (!customer) {
      byId('paymentModalNote').textContent = 'Selecciona un cliente y aplica el pago a una o varias facturas.';
    } else if (!selected.length) {
      byId('paymentModalNote').textContent = 'Selecciona al menos una factura para aplicar el pago.';
    } else if (overBalance) {
      byId('paymentModalNote').textContent = 'El monto aplicado a una factura supera su saldo pendiente.';
    } else if (overPayment) {
      byId('paymentModalNote').textContent = 'La aplicación excede el pago recibido por ' + money(applied - amount) + '.';
    } else if (amount <= 0) {
      byId('paymentModalNote').textContent = 'Captura el monto del pago para distribuirlo entre las facturas.';
    } else if (applied <= 0) {
      byId('paymentModalNote').textContent = 'Asigna un monto a al menos una factura.';
    } else if (!card.valid) {
      byId('paymentModalNote').textContent = card.message;
    } else if (unapplied > 0) {
      byId('paymentModalNote').textContent = 'Quedarán ' + money(unapplied) + ' sin aplicar en este pago.';
    } else {
      byId('paymentModalNote').textContent = 'El pago se aplicará a ' + selected.length + (selected.length === 1 ? ' factura' : ' facturas') + ' y quedará listo para timbrar.';
    }
  }

  function updatePaymentDraft() {
    const customer = paymentDraftCustomer();
    if (!customer || !state.paymentDraft) {
      updatePaymentSummary();
      return;
    }
    if (state.paymentDraft.auto) {
      distributePaymentDraft();
    } else {
      updatePaymentSummary();
    }
  }

  function closePaymentCustomerResults() {
    const input = byId('paymentCustomer');
    const results = byId('paymentCustomerResults');
    if (!input || !results) return;
    results.hidden = true;
    results.innerHTML = '';
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    paymentCustomerActiveIndex = -1;
  }

  function resetPaymentCustomerDraft() {
    state.paymentDraft = {
      customerKey: '',
      selected: {},
      allocations: {},
      auto: true
    };
    byId('paymentAmount').value = '';
    byId('paymentModalSub').textContent = 'Selecciona un cliente y aplica el pago a sus facturas.';
    renderPaymentCustomerSummary();
    renderPaymentInvoiceList();
  }

  function clearPaymentCustomerSelection(focusInput) {
    resetPaymentCustomerDraft();
    byId('paymentCustomer').value = '';
    byId('paymentCustomerClear').hidden = true;
    closePaymentCustomerResults();
    if (focusInput) byId('paymentCustomer').focus();
  }

  function renderPaymentCustomerResults(query) {
    const input = byId('paymentCustomer');
    const results = byId('paymentCustomerResults');
    const term = normalize(query || '');
    if (!term) {
      closePaymentCustomerResults();
      return;
    }
    const customers = paymentCustomers().filter((customer) => {
      const record = paymentCustomerRecord(customer);
      const haystack = [customer.name, customer.customerId, record && record.rfc, record && record.phone].filter(Boolean).join(' ');
      return normalize(haystack).includes(term);
    });
    if (!customers.length) {
      results.innerHTML = '<div class="payment-customer-empty">Sin clientes activos que coincidan con la búsqueda.</div>';
      results.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      input.removeAttribute('aria-activedescendant');
      paymentCustomerActiveIndex = -1;
      return;
    }
    paymentCustomerActiveIndex = 0;
    results.innerHTML = customers.map((customer, index) => {
      const record = paymentCustomerRecord(customer);
      const selected = state.paymentDraft && state.paymentDraft.customerKey === customer.key;
      const meta = [record && record.rfc, record && record.phone].filter(Boolean).join(' · ') || 'Cliente';
      const count = customer.accounts.length;
      return '<button type="button" class="payment-customer-option' + (index === 0 ? ' is-active' : '') + (selected ? ' is-selected' : '') + '" id="paymentCustomerOption-' + index + '" data-payment-customer="' + escapeHtml(customer.key) + '" role="option" aria-selected="' + selected + '">' +
        '<span class="customer-avatar">' + escapeHtml(paymentCustomerInitials(customer.name)) + '</span>' +
        '<span class="payment-customer-option-main"><strong>' + escapeHtml(customer.name) + '</strong><span>' + escapeHtml(meta) + '</span></span>' +
        '<span class="payment-customer-option-balance">' + money(customer.balance) + '<small>' + count + (count === 1 ? ' factura' : ' facturas') + '</small></span>' +
      '</button>';
    }).join('');
    results.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    input.setAttribute('aria-activedescendant', 'paymentCustomerOption-0');
  }

  function movePaymentCustomerActive(delta) {
    const options = Array.from(document.querySelectorAll('#paymentCustomerResults .payment-customer-option'));
    if (!options.length) return;
    paymentCustomerActiveIndex = (paymentCustomerActiveIndex + delta + options.length) % options.length;
    options.forEach((option, index) => {
      option.classList.toggle('is-active', index === paymentCustomerActiveIndex);
    });
    const active = options[paymentCustomerActiveIndex];
    byId('paymentCustomer').setAttribute('aria-activedescendant', active.id);
    active.scrollIntoView({ block: 'nearest' });
  }

  function selectPaymentCustomer(customerKey, focusAmount) {
    const customer = paymentCustomerByKey(customerKey);
    if (!customer) return;
    const selected = {};
    customer.accounts.forEach((account) => {
      selected[account.key] = true;
    });
    state.paymentDraft = {
      customerKey: customer.key,
      selected,
      allocations: {},
      auto: true
    };
    byId('paymentCustomer').value = customer.name;
    byId('paymentCustomerClear').hidden = false;
    closePaymentCustomerResults();
    const total = customer.balance;
    byId('paymentAmount').value = total ? (total / 100).toFixed(2) : '';
    byId('paymentModalSub').textContent = 'Aplica el pago a una o varias facturas de ' + customer.name + '.';
    renderPaymentCustomerSummary();
    renderPaymentInvoiceList();
    if (total) distributePaymentDraft(total);
    else updatePaymentSummary();
    if (focusAmount) {
      setTimeout(() => {
        const input = byId('paymentAmount');
        if (input) {
          input.focus();
          input.select();
        }
      }, 40);
    }
  }

  function handlePaymentCustomerInput() {
    const input = byId('paymentCustomer');
    const customer = paymentDraftCustomer();
    if (customer && normalize(input.value) !== normalize(customer.name)) {
      resetPaymentCustomerDraft();
    }
    byId('paymentCustomerClear').hidden = !input.value;
    renderPaymentCustomerResults(input.value);
  }

  function handlePaymentCustomerKeydown(event) {
    const results = byId('paymentCustomerResults');
    const input = byId('paymentCustomer');
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (results.hidden) {
        if (!input.value.trim()) return;
        renderPaymentCustomerResults(input.value);
      }
      if (results.hidden) return;
      event.preventDefault();
      movePaymentCustomerActive(event.key === 'ArrowDown' ? 1 : -1);
      return;
    }
    if (event.key === 'Enter' && !results.hidden) {
      const options = Array.from(results.querySelectorAll('.payment-customer-option'));
      if (!options.length) return;
      event.preventDefault();
      event.stopPropagation();
      const index = paymentCustomerActiveIndex >= 0 && paymentCustomerActiveIndex < options.length ? paymentCustomerActiveIndex : 0;
      selectPaymentCustomer(options[index].getAttribute('data-payment-customer'), true);
      return;
    }
    if (event.key === 'Escape' && !results.hidden) {
      event.preventDefault();
      event.stopPropagation();
      closePaymentCustomerResults();
    }
  }

  function handlePaymentCustomerResultsClick(event) {
    const option = event.target.closest('[data-payment-customer]');
    if (!option) return;
    selectPaymentCustomer(option.getAttribute('data-payment-customer'), true);
  }

  function handlePaymentCustomerFocus() {
    const customer = paymentDraftCustomer();
    const input = byId('paymentCustomer');
    if (customer) {
      setTimeout(() => input.select(), 0);
      return;
    }
    if (input.value.trim()) renderPaymentCustomerResults(input.value);
  }

  function handlePaymentInvoiceChange(event) {
    const target = event.target;
    if (!target.matches('[data-payment-select]') || !state.paymentDraft) return;
    const key = target.getAttribute('data-payment-select');
    if (target.checked) {
      state.paymentDraft.selected[key] = true;
    } else {
      delete state.paymentDraft.selected[key];
      delete state.paymentDraft.allocations[key];
    }
    state.paymentDraft.auto = true;
    distributePaymentDraft();
    renderPaymentCustomerSummary();
    renderPaymentQuick();
  }

  function handlePaymentInvoiceInput(event) {
    const target = event.target;
    if (!target.matches('[data-payment-alloc]') || !state.paymentDraft) return;
    const key = target.getAttribute('data-payment-alloc');
    const amount = Math.max(0, toCents(target.value));
    state.paymentDraft.allocations[key] = amount;
    state.paymentDraft.auto = false;
    updatePaymentSummary();
  }

  function handlePaymentInvoiceClick(event) {
    const button = event.target.closest('[data-payment-fill]');
    if (!button || !state.paymentDraft) return;
    const key = button.getAttribute('data-payment-fill');
    const account = paymentAccountByKey(key);
    if (!account) return;
    state.paymentDraft.selected[key] = true;
    state.paymentDraft.allocations[key] = account.balance;
    state.paymentDraft.auto = false;
    syncPaymentInvoiceInputs();
    renderPaymentCustomerSummary();
    renderPaymentQuick();
    updatePaymentSummary();
  }

  function handlePaymentAutoApply() {
    const customer = paymentDraftCustomer();
    if (!customer || !state.paymentDraft) return;
    let selected = paymentSelectedAccounts(customer, state.paymentDraft.selected);
    if (!selected.length) {
      customer.accounts.forEach((account) => {
        state.paymentDraft.selected[account.key] = true;
      });
      selected = customer.accounts.slice();
    }
    let amount = Math.max(0, toCents(byId('paymentAmount').value));
    if (amount <= 0) {
      amount = selected.reduce((sum, account) => sum + account.balance, 0);
      byId('paymentAmount').value = (amount / 100).toFixed(2);
    }
    distributePaymentDraft(amount);
    renderPaymentCustomerSummary();
    renderPaymentQuick();
  }

  function confirmAccountPayment() {
    const customer = paymentDraftCustomer();
    if (!customer || !state.paymentDraft) {
      closeModal('paymentModal');
      showToast('Selecciona un cliente con facturas abiertas.', 'warn');
      return;
    }
    if (!currentShift().open) {
      closeModal('paymentModal');
      showToast('Abre un turno antes de registrar cobros.', 'warn');
      switchView('turno');
      return;
    }
    const amount = Math.max(0, toCents(byId('paymentAmount').value));
    if (amount <= 0) {
      showToast('Captura un monto mayor a cero.', 'warn');
      byId('paymentAmount').focus();
      return;
    }
    const selected = paymentSelectedAccounts(customer, state.paymentDraft.selected);
    const entries = selected.map((account) => {
      return {
        account,
        amount: Math.max(0, state.paymentDraft.allocations[account.key] || 0)
      };
    }).filter((entry) => entry.amount > 0);
    if (!entries.length) {
      showToast('Aplica el pago a al menos una factura.', 'warn');
      return;
    }
    if (entries.some((entry) => entry.amount > entry.account.balance)) {
      showToast('El monto aplicado a una factura supera su saldo pendiente.', 'warn');
      return;
    }
    const applied = entries.reduce((sum, entry) => sum + entry.amount, 0);
    if (applied > amount) {
      showToast('La aplicación excede el pago recibido.', 'warn');
      return;
    }
    const card = paymentCardDetails();
    if (!card.valid) {
      showToast(card.message, 'warn');
      if (!card.bank) byId('paymentBank').focus();
      else byId('paymentCardReference').focus();
      return;
    }

    const method = card.method;
    const methodLabel = paymentMethodLabel(method);
    const number = state.paymentSeq[branchKey()];
    const id = 'PG-' + String(number).padStart(4, '0');
    const note = byId('paymentNote').value.trim();
    const createdAt = new Date().toISOString();
    const unapplied = amount - applied;
    const allocations = entries.map((entry) => {
      return {
        type: entry.account.type,
        targetId: entry.account.id,
        amount: entry.amount,
        balanceBefore: entry.account.balance,
        balanceAfter: Math.max(0, entry.account.balance - entry.amount)
      };
    });

    state.paymentSeq[branchKey()] = number + 1;
    entries.forEach((entry) => {
      if (entry.account.type === 'layaway') {
        const layaway = (state.layaways[branchKey()] || []).find((record) => record.id === entry.account.id);
        if (layaway) {
          layaway.balance = Math.max(0, layaway.balance - entry.amount);
          layaway.status = layaway.balance === 0 ? 'Liquidado' : 'Activo';
          layaway.lastPaymentAt = createdAt;
        }
      } else {
        const sale = salesHistory().find((record) => record.id === entry.account.id);
        if (sale) {
          const currentBalance = typeof sale.creditBalance === 'number' ? sale.creditBalance : sale.total;
          sale.creditBalance = Math.max(0, currentBalance - entry.amount);
          sale.creditPaid = Math.max(0, sale.total - sale.creditBalance);
          const saleCustomer = company().customers.find((record) => record.id === sale.customerId || record.name === sale.customer);
          if (saleCustomer && saleCustomer.credit != null) {
            saleCustomer.credit += entry.amount;
          }
        }
      }
    });

    state.payments[branchKey()].push({
      id,
      customerName: customer.name,
      customerId: customer.customerId,
      amount,
      appliedTotal: applied,
      unapplied,
      method,
      methodLabel,
      bank: card.bank,
      bankLabel: card.bankLabel,
      cardReference: card.reference,
      allocations,
      stampStatus: 'pending',
      shiftNumber: currentShift().number,
      note,
      createdAt
    });

    if (method === 'cash') currentShift().cashSales += amount;
    if (method === 'card') currentShift().cardSales += amount;
    if (method === 'transfer') currentShift().transferSales += amount;
    if (!state.online) state.pending += 1;

    closeModal('paymentModal');
    state.paymentDraft = null;
    state.paymentTarget = null;
    renderPayments();
    renderShift();
    renderReports();
    renderConnection();
    renderCustomers();

    if (entries.length === 1) {
      const only = entries[0];
      const settled = only.amount === only.account.balance;
      const prefix = only.account.type === 'layaway' ? 'Apartado ' : 'Crédito ';
      showToast(prefix + only.account.id + (settled ? ' liquidado con ' : ' con abono de ') + money(applied) + ' en ' + methodLabel + '.' +
        (unapplied > 0 ? ' Sin aplicar: ' + money(unapplied) + '.' : ''));
    } else {
      showToast('Pago ' + id + ' por ' + money(applied) + ' aplicado a ' + entries.length + ' facturas en ' + methodLabel + '.' +
        (unapplied > 0 ? ' Sin aplicar: ' + money(unapplied) + '.' : ''));
    }
    openPaymentDetail(id);
  }

  function openPaymentDetail(paymentId) {
    const payment = paymentById(paymentId);
    if (!payment) {
      showToast('El pago ya no está disponible.', 'warn');
      return;
    }
    state.paymentDetailId = payment.id;
    renderPaymentDetail();
    openModal('paymentDetailModal', paymentIsStamped(payment) ? null : 'stampPaymentBtn');
  }

  function renderPaymentDetail() {
    const payment = state.paymentDetailId ? paymentById(state.paymentDetailId) : null;
    if (!payment) {
      closeModal('paymentDetailModal');
      return;
    }
    const allocations = paymentStoredAllocations(payment);
    const stamped = paymentIsStamped(payment);
    const unapplied = payment.unapplied || 0;
    byId('paymentReceiptTitle').textContent = 'Pago ' + payment.id;
    byId('paymentReceiptSub').textContent = 'Desglose de facturas y estado del timbre';
    byId('paymentReceiptStatus').className = 'tag ' + (stamped ? 'ok' : 'warn');
    byId('paymentReceiptStatus').textContent = stamped ? 'Timbrado' : 'Por timbrar';
    byId('paymentReceiptAmount').textContent = money(payment.amount);
    const cardInfo = payment.method === 'card'
      ? [payment.bankLabel, payment.cardReference ? 'Ref ' + payment.cardReference : ''].filter(Boolean).join(' · ')
      : '';
    byId('paymentReceiptMeta').textContent = payment.methodLabel + ' · ' + allocations.length + (allocations.length === 1 ? ' factura' : ' facturas') +
      (cardInfo ? ' · ' + cardInfo : '') +
      (unapplied > 0 ? ' · Sin aplicar ' + money(unapplied) : '');
    byId('paymentReceiptCustomer').textContent = payment.customerName;
    byId('paymentReceiptDate').textContent = paymentDateLabel(payment.createdAt);
    byId('paymentReceiptCount').textContent = allocations.length + (allocations.length === 1 ? ' factura' : ' facturas');
    byId('paymentReceiptAllocations').innerHTML = allocations.length ? allocations.map((allocation) => {
      const typeLabel = allocation.type === 'layaway' ? 'Apartado' : 'Crédito';
      const balanceAfter = typeof allocation.balanceAfter === 'number' ? money(allocation.balanceAfter) : '—';
      return '<div class="payment-receipt-row">' +
        '<div class="payment-receipt-row-main"><strong>' + escapeHtml(allocation.targetId || '—') + '</strong><span>' + typeLabel + ' · aplicado</span></div>' +
        '<span class="payment-receipt-row-amount">' + money(allocation.amount) + '</span>' +
        '<span class="payment-receipt-row-balance">Saldo<strong>' + balanceAfter + '</strong></span>' +
      '</div>';
    }).join('') : '<div class="payment-invoice-empty">Este pago no tiene facturas aplicadas.</div>';
    const stampBox = document.querySelector('#paymentDetailModal .payment-receipt-stamp');
    if (stampBox) stampBox.classList.toggle('is-stamped', stamped);
    byId('paymentReceiptUuid').textContent = stamped ? (payment.uuid || 'UUID no disponible') : 'Sin timbrar';
    byId('paymentReceiptStampNote').textContent = stamped
      ? 'CFDI de pago timbrado. El complemento quedó asociado a las facturas aplicadas.'
      : !state.online
        ? 'Sin conexión con el PAC. El pago quedó registrado y podrás timbrarlo al reconectar.'
        : 'El timbrado genera el complemento de pago de las facturas aplicadas.';
    const stampButton = byId('stampPaymentBtn');
    stampButton.textContent = stamped ? 'Pago timbrado' : 'Timbrar pago';
    stampButton.disabled = stamped || !state.online;
    stampButton.title = !stamped && !state.online ? 'Recupera la conexión para timbrar el pago.' : '';
  }

  function stampCurrentPayment() {
    const payment = state.paymentDetailId ? paymentById(state.paymentDetailId) : null;
    if (!payment) {
      showToast('El pago ya no está disponible.', 'warn');
      return;
    }
    if (paymentIsStamped(payment)) {
      showToast('Este pago ya está timbrado.', 'warn');
      return;
    }
    if (!state.online) {
      showToast('Sin conexión con el PAC. El pago sigue pendiente de timbrar.', 'warn');
      renderPaymentDetail();
      return;
    }
    payment.stampStatus = 'stamped';
    payment.uuid = fakeUuid();
    payment.stampedAt = new Date().toISOString();
    renderPayments();
    renderPaymentDetail();
    showToast('Pago ' + payment.id + ' timbrado. UUID ' + payment.uuid + '.');
  }

  function fakeUuid() {
    const hex = () => Math.floor(Math.random() * 16).toString(16).toUpperCase();
    const segment = (length) => Array.from({ length }, hex).join('');
    return [8, 4, 4, 4, 12].map(segment).join('-');
  }

  function openTicketDrawer() {
    if (state.view !== 'venta') return;
    byId('ticketRail').classList.add('is-open');
    byId('ticketBackdrop').hidden = false;
    byId('ticketToggle').classList.add('is-hidden');
  }

  function closeTicketDrawer() {
    byId('ticketRail').classList.remove('is-open');
    byId('ticketBackdrop').hidden = true;
    byId('ticketToggle').classList.toggle('is-hidden', state.view !== 'venta');
  }

  function openPopover(popoverId, buttonId) {
    closePopovers();
    byId(popoverId).hidden = false;
    byId(buttonId).setAttribute('aria-expanded', 'true');
  }

  function togglePopover(popoverId, buttonId) {
    const popover = byId(popoverId);
    const isOpen = !popover.hidden;
    closePopovers();
    if (!isOpen) {
      popover.hidden = false;
      byId(buttonId).setAttribute('aria-expanded', 'true');
    }
  }

  function closePopovers() {
    ['connectionPopover', 'printerPopover'].forEach((id) => {
      byId(id).hidden = true;
    });
    byId('connectionBtn').setAttribute('aria-expanded', 'false');
    byId('printerBtn').setAttribute('aria-expanded', 'false');
  }

  function openModal(id, focusId) {
    document.querySelectorAll('.modal-layer.is-open').forEach((layer) => {
      if (layer.id !== id) {
        layer.classList.remove('is-open');
        layer.setAttribute('aria-hidden', 'true');
      }
    });
    const layer = byId(id);
    if (!layer) return;
    layer.classList.add('is-open');
    layer.setAttribute('aria-hidden', 'false');
    const focusTarget = focusId ? byId(focusId) : layer.querySelector('input:not([type="hidden"]), select, textarea, button.btn-primary, button');
    if (focusTarget) setTimeout(() => focusTarget.focus({ preventScroll: true }), 40);
  }

  function closeModal(id) {
    const layer = typeof id === 'string' ? byId(id) : id;
    if (!layer) return;
    layer.classList.remove('is-open');
    layer.setAttribute('aria-hidden', 'true');
    if (layer.id === 'payModal' && printTimer) {
      clearTimeout(printTimer);
      printTimer = null;
    }
    if (layer.id === 'companyModal') resetCompanyModal();
    if (layer.id === 'confirmActionModal') state.confirmCallback = null;
  }

  function updateClock() {
    const now = new Date();
    byId('clock').textContent = timeFormat.format(now);
    byId('todayLabel').textContent = dateFormat.format(now).replace(',', '');
  }

  function showToast(message, variant) {
    const toast = document.createElement('div');
    toast.className = 'toast' + (variant ? ' ' + variant : '');
    const icon = variant === 'error' ? 'i-alert' : variant === 'warn' ? 'i-alert' : 'i-check-circle';
    toast.innerHTML = '<svg aria-hidden="true"><use href="#' + icon + '"/></svg><span>' + escapeHtml(message) + '</span>';
    byId('toasts').appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity .2s ease';
      setTimeout(() => toast.remove(), 220);
    }, 3600);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
