import { clienteBody, type ClienteBody } from '../api/clienteBody';
import { ApiError } from '../api/errors';
import { repos } from './repositories';
import type { Customer } from './types';

/** `retryable`: el fallo pudo no haber llegado al servidor (red/5xx): el reintento conserva la misma Idempotency-Key; un rechazo la renueva. */
export type CreateCustomerResult = { ok: true; customer: Customer } | { ok: false; message: string; retryable?: boolean };

export interface CreateCustomerDeps {
  /** `api`: se graba primero en el servidor; `mock`: solo local (pruebas/e2e). */
  mode: 'api' | 'mock';
  /** `POST /clientes/` con la `Idempotency-Key` estable del intento. */
  send?(body: ClienteBody, idempotencyKey: string): Promise<{ duplicate: boolean; serverFolio?: string }>;
  idempotencyKey: string;
}

/**
 * Alta de cliente EN LÍNEA: el servidor es la fuente de verdad, así que el cliente solo se guarda local si el servidor lo aceptó.
 * Un rechazo o la falta de conexión no crean nada (el formulario conserva lo capturado).
 */
export async function createCustomer(customer: Customer, deps: CreateCustomerDeps): Promise<CreateCustomerResult> {
  if (deps.mode === 'api') {
    if (!deps.send) return { ok: false, message: 'No hay conexión configurada con el servidor.' };
    try {
      const res = await deps.send(clienteBody(customer), deps.idempotencyKey);
      if (res.duplicate) return { ok: false, message: `Ya existe un cliente con el código ${customer.id} o ese RFC en el servidor.` };
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.kind === 'network') return { ok: false, retryable: true, message: 'Sin conexión: el alta de clientes requiere conexión con el servidor.' };
        if (e.kind === 'unauthorized') return { ok: false, message: 'Tu sesión expiró. Vuelve a iniciar sesión.' };
        return { ok: false, retryable: e.kind === 'server', message: `El servidor no aceptó el cliente${e.detail ? `: ${e.detail}` : '.'}` };
      }
      return { ok: false, message: 'No se pudo guardar el cliente. Intenta de nuevo.' };
    }
  }
  await repos.customer.save(customer);
  return { ok: true, customer };
}
