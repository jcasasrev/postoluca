import type { Posnbr, RawClienteParcial } from '../api/posnbr';
import { mapCustomer } from '../api/posnbr';
import { db } from './db';
import type { Customer } from './types';

/**
 * Mezcla la consulta por código sobre el cliente local. La consulta puede ser parcial (sin crédito ni correo): esos datos solo se
 * reemplazan si el backend los trae. Lista de precio (tipo, descuento de taller y factores) siempre se actualiza.
 */
export function mergeFresh(local: Customer, raw: RawClienteParcial, companyId: string): Customer {
  const fresh = mapCustomer(raw, companyId);
  const has = (k: keyof RawClienteParcial) => raw[k] !== undefined && raw[k] !== null;
  const merged: Customer = { ...local, type: fresh.type };
  if (fresh.name) merged.name = fresh.name;
  if (fresh.rfc) merged.rfc = fresh.rfc;
  if (fresh.address) merged.address = fresh.address;
  if (fresh.zip) merged.zip = fresh.zip;
  if (fresh.email) merged.email = fresh.email;
  if (fresh.priceList) merged.priceList = fresh.priceList;
  if (fresh.cfdi) merged.cfdi = fresh.cfdi;
  if (has('CreditoTotal')) merged.creditLimit = fresh.creditLimit;
  if (has('DiasCredito')) merged.terms = fresh.terms;
  merged.factors = fresh.factors;
  if (fresh.type === 'taller') merged.workshopDiscount = fresh.workshopDiscount;
  else delete merged.workshopDiscount;
  return merged; // saldo, bloqueo y mora locales se conservan (los fija la cartera)
}

/**
 * Vuelve a consultar al cliente por su código (se hace en cada nota: la lista local puede estar vieja) y lo guarda en Dexie.
 * Sin datos del backend o con error devuelve el cliente local, sin lanzar.
 */
export async function refreshCustomer(api: Pick<Posnbr, 'cliente'>, companyId: string, id: string): Promise<Customer | undefined> {
  const local = await db.customers.get([companyId, id]);
  if (!local || id === 'public') return local;
  try {
    const raw = await api.cliente(id);
    if (!raw || raw.Codigo.trim() !== id) return local; // sin datos o respuesta de otro cliente: no se confía
    const merged = mergeFresh(local, raw, companyId);
    await db.customers.put(merged);
    return merged;
  } catch {
    return local; // sin red o backend caído: sigue la caché (offline-first)
  }
}
