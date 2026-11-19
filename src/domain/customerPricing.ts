/** Lista de precio según el tipo de cliente (AGENTS.md §3 «Lista de Precio»). */
export type CustomerType = 'publico' | 'taller' | 'mayoreo';

/** Factores del cliente que usa la ecuación de mayoreo del producto. */
export interface CustomerFactors { desimpor?: number; fabrica?: number; llaycam?: number }
export type FactorField = keyof CustomerFactors;

/** Ecuación del producto: público × literal, o mayoreo × un factor del cliente. */
export type PriceRule = { kind: 'public'; factor: number } | { kind: 'wholesale'; field: FactorField };

export interface PricingCustomer { type?: CustomerType; workshopDiscount?: number; factors?: CustomerFactors }
export interface PricedProduct { price: number; wholesale?: number; priceRule?: PriceRule }

/**
 * Interpreta  del backend (p. ej. «pp01ud*0.85#1», «pp01ud*desimpor#1»; pp01ud = precio público, el sufijo #n se ignora).
 * Cualquier otro valor (incl. «pp01ud*desnal», «pp01ud#1» o vacío) devuelve undefined = precio de mayoreo tal cual.
 */
export function parseEquation(raw?: string | null): PriceRule | undefined {
  const eq = (raw ?? '').trim().toLowerCase().replace(/#.*$/, '').trim();
  const lit = /^pp01ud\*(\d+(?:\.\d+)?)$/.exec(eq);
  if (lit) { const factor = Number(lit[1]); return factor > 0 ? { kind: 'public', factor } : undefined; }
  const f = /^pp01ud\*(desimpor|fabrica|llaycam)$/.exec(eq);
  return f ? { kind: 'wholesale', field: f[1] as FactorField } : undefined;
}

/**
 * Precio unitario en centavos para el cliente: taller = público − `workshopDiscount` % ; mayoreo = precio de mayoreo del producto
 * (si no lo tiene, público); público o sin cliente = precio público.
 * `special` (centavos) es la oferta especial del producto para esa lista (DM_MAY en mayoreo, DM_PUB en público): reemplaza la lista sin
 * cálculo (en mayoreo gana sobre la ecuación; en taller, DM_TAL, además anula el descuento del cliente).
 */
export function unitPriceFor(product: PricedProduct, customer?: PricingCustomer | null, special?: number | null, workshopAllowed?: boolean): number {
  if (customer?.type === 'taller') {
    if (special && special > 0) return special; // precio especial de taller (DM_TAL): reemplaza el precio y anula el descuento
    if (workshopAllowed === false) return product.price; // artículo fuera de la lista de taller: sin descuento
    const pct = Math.min(100, Math.max(0, Number(customer.workshopDiscount) || 0));
    return Math.max(0, Math.round(product.price * (1 - pct / 100)));
  }
  if (customer?.type === 'mayoreo') {
    if (special && special > 0) return special; // oferta especial: reemplaza la lista, sin cálculo
    const rule = product.priceRule;
    if (rule?.kind === 'public') return Math.round(product.price * rule.factor);
    const base = (product.wholesale ?? 0) > 0 ? product.wholesale! : product.price;
    const factor = rule?.kind === 'wholesale' ? Number(customer.factors?.[rule.field]) : 0;
    return factor > 0 ? Math.round(base * factor) : base; // factor 0 o ausente = sin descuento configurado
  }
  if (special && special > 0) return special; // público / sin cliente: la oferta especial reemplaza el precio público
  return product.price;
}

/** Precio de lista a mostrar como "antes" cuando el cliente tiene descuento de taller; undefined si no hay descuento. */
export function listPriceFor(product: PricedProduct, customer?: PricingCustomer | null, workshopAllowed?: boolean, special?: number | null): number | undefined {
  if (special && special > 0) return undefined; // precio especial: reemplaza, no se rotula como descuento
  return unitPriceFor(product, customer, undefined, workshopAllowed) < product.price && customer?.type === 'taller' ? product.price : undefined;
}

/** Etiqueta corta del tipo de cliente para el ticket en pantalla; vacía para público. */
export function priceListLabel(customer?: PricingCustomer | null): string {
  if (customer?.type === 'taller') {
    const pct = Math.min(100, Math.max(0, Number(customer.workshopDiscount) || 0));
    return pct > 0 ? `Taller −${pct}%` : 'Taller';
  }
  return customer?.type === 'mayoreo' ? 'Mayoreo' : '';
}
