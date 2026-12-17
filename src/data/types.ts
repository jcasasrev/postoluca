import type { Product } from '../domain/types';
import type { Transfer } from '../domain/transfers';
import type { InvoiceStatus } from '../domain/invoicing';
import type { Tender } from '../domain/payment';
import type { Promotion } from '../domain/types';

export type BranchKey = 'principal' | 'alterno';
export type Warehouse = BranchKey | 'transit';
/** `caja`: venta enviada a caja sin pago (Enviar a caja); se cobra después. */
export type PayMethod = 'cash' | 'card' | 'transfer' | 'mixed' | 'credit' | 'voucher' | 'caja';

/** Modalidad del usuario (backend): define sucursal, bodega, caja y los siguientes folios de venta y devolución. */
export interface Modality { code: string; kosu: string; kobo: string; register: string; saleFolio: string; returnFolio: string;
  /** Siguiente folio numérico de ventas pendientes, si el backend lo manda (`FolioPendiente`). */
  pendingFolio?: string }

/** Turno de trabajo del backend (`GET /turnos/`): el cajero elige uno al iniciar sesión y su `id` viaja como `turno` en los documentos. */
export interface Turno { id: string; name: string }

export interface Branch { key: BranchKey; companyId: string; name: string; register: string; cashier: string }

export interface Company {
  id: string; short: string; legal: string; rfc: string; serie: string; invoiceSerie: string;
  csd: string; promoText: string; branches: Branch[];
  /** Datos fiscales del emisor para el PDF del CFDI (opcionales: se imprime «—» si faltan). */
  regime?: string; zip?: string;
  /** Domicilio fiscal de una línea (del backend). */
  address?: string;
  /** Logo para el PDF del CFDI (data URL o URL de imagen). Si falta se imprime la razón social. */
  logo?: string;
}

export interface ProductRecord extends Product {
  /** Clave de producto/servicio y unidad del SAT, del catálogo del backend. */
  satKey?: string; satUnit?: string;
  /** Unidades de medida del producto (`ud01pr`/`ud02pr`) y su equivalencia (`rludpr`: piezas de la unidad 2 en la 1). */
  unit1?: string; unit2?: string; rludpr?: number;
  /** Tipo de producto del backend (TIPR, ej. 'FPN'). */
  tipr?: string;
  /** Código de familia del backend (p. ej. 'BICI'); `family` lleva el nombre. */
  familyCode?: string;
  nameNorm: string;
  /** Precio de mayoreo en centavos (campo `mayoreo` del backend). */
  wholesale?: number;
  /** Ecuación de precio para clientes de mayoreo (campo `ECUACION`). */
  priceRule?: import('../domain/customerPricing').PriceRule;
  stock: Record<Warehouse, number>;
  min: number;
  icon: string;
}

export interface Customer {
  id: string; companyId: string; name: string; rfc: string; phone?: string;
  creditLimit: number | null; terms: string; balance: number; blocked?: boolean; overdue?: boolean;
  /** Datos del backend (opcionales): código en `id`, contacto y datos de facturación. */
  email?: string; address?: string; zip?: string; municipality?: string; state?: string; /** Códigos del backend (KOCM / KOCI) de municipio y estado. */ municipalityCode?: string; stateCode?: string;
  /** Lista de precios de venta del cliente (LVEN, p. ej. 'TABPPP1P'). */
  priceList?: string;
  cfdi?: { use: string; regime: string; payMethod: string; payForm: string };
  /** Lista de precio: público (por defecto), taller (con % de descuento) o mayoreo. */
  type?: 'publico' | 'taller' | 'mayoreo'; workshopDiscount?: number;
  /** Factores DESIMPOR / FABRICA / LLAYCAM del cliente (ecuación de mayoreo). */
  factors?: { desimpor?: number; fabrica?: number; llaycam?: number };
}

export interface SaleLine { productId: string; name: string; sku: string; qty: number; price: number; returned: number; discount?: number;
  /** Unidades y equivalencia del producto al vender (se congelan para que un reenvío mande lo mismo). */
  unit1?: string; unit2?: string; rludpr?: number; tipr?: string;
  /** Precio de lista antes del descuento de taller (el cobrado va en `price`). */
  listPrice?: number }

export interface Sale {
  id: string; companyId: string; branch: BranchKey; createdAt: string; customerId: string;
  customerName: string; rfc: string; total: number; method: PayMethod; methodLabel: string;
  status: InvoiceStatus; shiftNumber: number; lines: SaleLine[];
  creditPaid?: number; creditBalance?: number; creditDue?: string;
  /** Días al vencimiento del cliente al momento de la venta (público 0; mayoreo sus días de crédito; apartado su plazo). */
  creditDays?: number;
  /** Lista de precios (LVEN) del cliente al momento de la venta; vacía para público en general. */
  priceList?: string;
  payments?: Tender[]; change?: number; discount?: number; promotions?: string[];
  /** Venta espejo de un apartado: mismo folio que el `Layaway`; la cuenta por cobrar vive en el apartado. */
  origin?: 'layaway';
  /** Venta enviada a caja sin pago: nombre de quien compra, capturado en «Enviar a caja» (viaja como `observacion`). */
  observation?: string;
  /** `IDMAEEDO` del documento en el servidor, si la respuesta de `POST /ventas/` lo devolvió (se usa al abonar). */
  idmaeedo?: number | string;
  /** `nudo` (número de documento) que asignó el servidor al grabar la venta: es el folio que se imprime. */
  nudo?: string;
}

export interface Shift {
  key: string; companyId: string; branch: BranchKey; open: boolean; number: number; openedAt: string;
  tickets: number; salesTotal: number; cashSales: number; cardSales: number; transferSales: number;
  /** Ventas pagadas con saldo a favor de una devolución (no es dinero en caja). */
  voucherSales?: number;
  creditSales: number; cashRefunds: number; opening: number; withdrawals: number; deposits?: number; counts: number[];
  movements?: ShiftMovement[]; closedAt?: string;
  cut?: { counted: number; expected: number; difference: number; authorizedBy?: string };
}

/**
 * Foto inmutable del corte Z al cerrar el turno (el registro del turno se sobrescribe al abrir el siguiente).
 * Viaja en el `payload` de la outbox y de ella se arma el cuerpo de `POST /corte-caja/`. Importes en centavos.
 */
export interface CorteSnapshot {
  companyId: string; branch: BranchKey; number: number; openedAt: string; closedAt: string; folio: string;
  cajero: string; kofu: string;
  opening: number; tickets: number; salesTotal: number; cashSales: number; cardSales: number; transferSales: number; creditSales: number; voucherSales: number;
  cashRefunds: number; withdrawals: number; deposits: number;
  counts: number[]; movements: ShiftMovement[];
  counted: number; expected: number; difference: number; authorizedBy?: string;
}

export interface TransferDoc extends Transfer { companyId: string }

export interface Payment {
  id: string; companyId: string; branch: BranchKey; type: 'layaway' | 'credit'; targetId: string;
  customerName: string; amount: number; method: PayMethod; methodLabel: string;
  balanceBefore: number; balanceAfter: number; shiftNumber: number; note: string; createdAt: string;
  uuid?: string;
  /** Datos para grabar el pago en el servidor: cliente, cajero y, con tarjeta/transferencia, banco y referencia. */
  customerId?: string; cashier?: string; bank?: string; reference?: string;
  /** Id del documento en el servidor (`IDMAEEDO` de la cartera) al que se abona. */
  idmaeedo?: number | string;
}

export interface ReturnDoc {
  id: string; companyId: string; branch: BranchKey; saleId: string; createdAt: string;
  lines: Array<{ productId: string; qty: number }>; reason: string; resolution: 'refund' | 'exchange' | 'credit';
  /** Saldo a favor del cliente (resolución `credit`): se aplica como pago de una nueva venta del mismo cliente hasta `expiresAt`. */
  credit?: { customerId: string; amount: number; remaining: number; expiresAt: string };
  refundMethod: PayMethod; total: number; creditNoteRequired: boolean; authorizedBy: string;
  exchange?: Array<{ productId: string; qty: number }>;
  settlement?: { kind: 'refund' | 'collect' | 'even'; amount: number }; restock?: boolean; creditApplied?: number;
  /**
   * Foto para grabar la devolución en el servidor (`POST /devoluciones/`): partidas devueltas con su precio y el descuento ya prorrateado
   * (importe = lo reembolsado), artículos del cambio, cliente y turno. Con ella un reenvío manda siempre lo mismo.
   */
  items?: SaleLine[]; exchangeItems?: SaleLine[]; shiftNumber?: number;
  /** Cambio de mercancía: folio de la venta (segundo documento) por el artículo nuevo, pagada con esta nota de crédito (NCV) más la diferencia. */
  exchangeSaleId?: string;
  customer?: { id: string; name: string; rfc: string; priceList?: string; creditDays?: number };
}

/** Cuenta por cobrar del endpoint de cartera (caché offline; el backend es la fuente de verdad). Importes en centavos. */
export interface Receivable {
  companyId: string; id: string; kind: 'layaway' | 'credit';
  customerId: string; customerName: string; rfc: string;
  total: number; paid: number; balance: number;
  createdAt: string; dueDate?: string;
  /** `IDMAEEDO` del documento en el servidor, tal como lo devuelve la cartera. */
  idmaeedo?: number | string;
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
  id: string; companyId: string; branch: BranchKey; kind: 'individual' | 'global' | 'credit_note' | 'payment';
  /** Complemento de pago (CFDI tipo P): abonos que ampara y número de parcialidad de la factura PPD (`relatedTo`). */
  paymentIds?: string[]; installment?: number;
  saleIds: string[]; uuid: string; total: number; createdAt: string; rfc: string; cancelled?: boolean;
  relatedTo?: string; cfdiUse?: string; payMethod?: string; payForm?: string; email?: string; name?: string; day?: string;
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

/** Recepción (local) de una guía de traslado: lo que el cajero recibió por partida. Se envía a POST /recepciones/ por la outbox. */
export interface GuiaRecepcion {
  companyId: string;
  idmaeedo: number;
  folio: string;
  sucursal: string;
  fecha: string;
  lineas: Array<{ idmaeddo: number; codigo: string; descripcion: string; unidad: string; esperada: number; recibida: number }>;
  estado: 'completa' | 'parcial' | 'sin_recibir';
  nota?: string;
  receivedBy: string;
  receivedByCode?: string;
  receivedAt: string;
  /** Folio de 10 dígitos que se envía a /recepciones/ (estable entre reintentos). */
  folioRecepcion?: string;
  /** Se grabó en el servidor: fecha y folio devuelto. */
  sentAt?: string;
  serverFolio?: string;
}
