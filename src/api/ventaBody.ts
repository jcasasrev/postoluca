import { splitIva } from '../domain/money';
import type { Sale, SaleLine } from '../data/types';

/** Contexto del equipo/usuario que graba la venta. */
export interface VentaContext {
  kosu: string; kobo: string; caja: string; modalidad: string; cajero: string; /** KOFU: código de funcionario del cajero. */ kofu: string;
  /** Turno elegido al iniciar sesión (`idTurno`); sin él se manda el contador local de aperturas. */
  turno?: number;
}

/** Cuerpo de `POST /ventas/`. Importes en pesos (la BD del sistema actual); el POS envía el folio y la clave de idempotencia. */
export interface VentaBody {
  folio: string; fecha: string; sucursal: string; bodega: string; caja: string; modalidad: string; cajero: string; kofu: string; turno: number;
  tipo: 'CONTADO' | 'CREDITO' | 'APARTADO';
  /** Tipo de documento (igual que `tipo`): la `forma` de cada pago es solo cómo se pagó, nunca el tipo de documento. */
  tipodoc: 'CONTADO' | 'CREDITO' | 'APARTADO';
  /** `lven`: lista de precios del cliente (público en general: TABPPZ1P). */
  cliente: { codigo: string; rfc: string; nombre: string; lven: string };
  /** Suma de las cantidades de todas las partidas (10 cámaras + 5 llantas = 15). */
  totalarticulos: number;
  /** Estado del documento: siempre 'C'. */
  esdo: 'C';
  /** Estado de pago: 'P' pendiente; 'C' cuando los pagos cubren el 100 % del total. */
  espgdo: 'P' | 'C';
  /** Valor abonado: total de los pagos (lo que abona al documento, sin el cambio), en pesos. */
  vaabdo: number;
  subtotal: number; descuento: number; iva: number; total: number; cambio: number; vencimiento?: string;
  /** Días al vencimiento del cliente: público 0, mayoreo sus días de crédito, apartado su plazo. */
  diasvencimiento: number;
  partidas: Array<{
    /** Consecutivo de captura de 5 dígitos (`NULIDO`): '00001' el primer artículo capturado, '00002' el segundo… */
    nulido: string;
    /** Tipo de producto (TIPR); 'FPN' si el catálogo local aún no lo trae. */
    tipr: string;
    codigo: string; descripcion: string; cantidad: number; precio: number; descuento: number;
    /** % de descuento de la partida (descuento ÷ (precio × cantidad) × 100, 2 decimales); 0 sin descuento. */
    porcentajedescuento: number;
    precioLista?: number; importe: number;
    iva: number; subtotal: number; preciosiniva: number; unidad1: string; unidad2: string; udtrpr: number; rludpr: number;
  }>;
  /** Enviar a caja: nombre de quien compra (venta CONTADO sin pagos, se cobra después en caja). */
  observacion?: string;
  /** `monto` = lo recibido; `cambio` = lo devuelto de ese pago (solo efectivo); `importe` = lo que abona al documento (monto − cambio). */
  pagos: Array<{ /** `tidp`: tipo de pago (EFE, TAR, TRA, NCV = nota de crédito de venta/devolución). */ tidp: 'EFE' | 'TAR' | 'TRA' | 'NCV'; forma: 'EFECTIVO' | 'TARJETA' | 'TRANSFERENCIA' | 'NCV'; monto: number; importe: number; cambio: number; banco?: string; referencia?: string; /** Con `NCV`: folio de la devolución cuyo saldo a favor se aplica. */ documento?: string }>;
}

/** `NULIDO` de la partida en la posición `i` (base 0): consecutivo de captura de 5 dígitos. Reutilizable por devoluciones. */
export const nulido = (i: number): string => String(i + 1).padStart(5, '0');
export const DEFAULT_TIPR = 'FPN';
/** Lista de precios (LVEN) por defecto de público en general. */
export const PUBLIC_LVEN = 'TABPPZ1P';
export const pesos = (cents: number) => Math.round(cents) / 100;
/** Precio unitario sin IVA (16 % incluido en el precio), en pesos con 4 decimales: no es exacto a centavos. */
const sinIva = (cents: number) => Math.round((cents / 1.16) * 100) / 10000;
const FORMA = { cash: 'EFECTIVO', card: 'TARJETA', transfer: 'TRANSFERENCIA', voucher: 'NCV' } as const;
const TIDP = { cash: 'EFE', card: 'TAR', transfer: 'TRA', voucher: 'NCV' } as const;

/**
 * Descuento total de la partida en centavos: el de lista (taller o pago en efectivo/débito, `listPrice − price` por pieza) más la parte de la
 * promoción (`discount`). Con descuento de lista `precio` es el precio de lista, de modo que `importe = precio × cantidad − descuento`.
 */
export function lineDiscount(l: Pick<SaleLine, 'price' | 'qty' | 'discount' | 'listPrice'>): { unit: number; discount: number } {
  const unit = l.listPrice && l.listPrice > l.price ? l.listPrice : l.price;
  return { unit, discount: Math.round((unit - l.price) * l.qty) + (l.discount ?? 0) };
}

/** % que representa `discount` de `gross` (ambos en centavos), con 2 decimales; 0 si no hay descuento. */
export const discountPct = (discount: number, gross: number): number => (discount > 0 && gross > 0 ? Math.round((discount / gross) * 10000) / 100 : 0);

/** Partidas del contrato (compartidas por ventas, pendientes y devoluciones) y sus totales en centavos. El IVA se desglosa por partida (redondeo por línea) y el encabezado es la suma: partidas y total cuadran al centavo. */
export function buildPartidas(saleLines: SaleLine[]): { partidas: VentaBody['partidas']; subtotal: number; iva: number; descuento: number } {
  const lines = saleLines.map((l) => ({ l, ...lineDiscount(l), importe: l.price * l.qty - (l.discount ?? 0) })).map((x) => ({ ...x, ...splitIva(x.importe) }));
  return {
    subtotal: lines.reduce((t, x) => t + x.subtotal, 0), iva: lines.reduce((t, x) => t + x.iva, 0), descuento: lines.reduce((t, x) => t + x.discount, 0),
    partidas: lines.map(({ l, unit, discount, importe, subtotal: sub, iva: tax }, i) => ({
      nulido: nulido(i), tipr: l.tipr || DEFAULT_TIPR, codigo: l.productId, descripcion: l.name, cantidad: l.qty, precio: pesos(unit), descuento: pesos(discount), porcentajedescuento: discountPct(discount, unit * l.qty),
      ...(l.listPrice ? { precioLista: pesos(l.listPrice) } : {}), importe: pesos(importe),
      iva: pesos(tax), subtotal: pesos(sub), preciosiniva: sinIva(unit),
      unidad1: l.unit1 || 'PZ', unidad2: l.unit2 || 'PZ', udtrpr: 1, rludpr: l.rludpr && l.rludpr > 0 ? l.rludpr : 1
    }))
  };
}

/** Traduce la venta local (centavos) al contrato del backend. Único punto a ajustar si cambian los nombres de campo. */
export function ventaBody(sale: Sale, ctx: VentaContext): VentaBody {
  const credit = sale.method === 'credit';
  const kind = sale.origin === 'layaway' ? 'APARTADO' : credit ? 'CREDITO' : 'CONTADO';
  const { partidas, subtotal, iva, descuento } = buildPartidas(sale.lines);
  const pagosBody = pagos(sale);
  // En centavos para comparar sin errores de flotante.
  const abonado = pagosBody.reduce((t, p) => t + Math.round(p.importe * 100), 0);
  return {
    esdo: 'C', espgdo: abonado >= Math.round(sale.total) && sale.total > 0 ? 'C' : 'P', vaabdo: pesos(abonado),
    folio: sale.id, fecha: sale.createdAt, sucursal: ctx.kosu, bodega: ctx.kobo, caja: ctx.caja, modalidad: ctx.modalidad, cajero: ctx.cajero, kofu: ctx.kofu,
    turno: ctx.turno ?? sale.shiftNumber, tipo: kind, tipodoc: kind,
    // Público en general: código interno C + sucursal + 0000 (solo para el servidor; localmente sigue siendo 'public').
    cliente: { codigo: sale.customerId === 'public' ? `C${ctx.kosu}0000` : sale.customerId, rfc: sale.rfc, nombre: sale.customerName, lven: sale.priceList || (sale.customerId === 'public' ? PUBLIC_LVEN : '') },
    totalarticulos: Math.round(partidas.reduce((t, p) => t + p.cantidad, 0) * 1000) / 1000,
    subtotal: pesos(subtotal), descuento: pesos(descuento), iva: pesos(iva), total: pesos(sale.total), cambio: pesos(sale.change ?? 0),
    ...(credit && sale.creditDue ? { vencimiento: sale.creditDue } : {}),
    diasvencimiento: sale.creditDays ?? 0,
    partidas,
    ...(sale.observation ? { observacion: sale.observation } : {}),
    // Crédito y Enviar a caja: sin pagos (no se recibió dinero). Apartado: el anticipo es un pago más (viaja en `sale.payments`).
    pagos: pagosBody
  };
}

/** El cambio sale del efectivo: se reparte entre los pagos en efectivo en orden, sin pasar de lo recibido en cada uno. */
function pagos(sale: Sale): VentaBody['pagos'] {
  let change = sale.change ?? 0;
  return (sale.payments ?? []).filter((p) => p.amount > 0).map((p) => {
    const cambio = p.method === 'cash' ? Math.min(change, p.amount) : 0;
    change -= cambio;
    return { tidp: TIDP[p.method], forma: FORMA[p.method], monto: pesos(p.amount), importe: pesos(p.amount - cambio), cambio: pesos(cambio),
      ...(p.method === 'card' && p.bank ? { banco: p.bank } : {}), ...(p.method !== 'cash' && p.method !== 'voucher' && p.reference?.trim() ? { referencia: p.reference.trim() } : {}),
      ...(p.method === 'voucher' && p.voucherId ? { documento: p.voucherId } : {}) };
  });
}
