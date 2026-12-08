import type { Customer } from '../data/types';
import { PUBLIC_LVEN } from './ventaBody';

/**
 * Cuerpo de `POST /clientes/`. Nombres supuestos a partir de los de `GET /clientes/` (Codigo, RFC, RazonSocial, Direccion, Email…);
 * es el único punto a ajustar si el contrato real difiere. Campos vacíos se omiten.
 */
export interface ClienteBody {
  Codigo: string; RFC: string; RazonSocial: string;
  Direccion?: string; Estado?: string; /** Código del estado (KOCI). */ KOCI?: string; Municipio?: string; /** Código del municipio (KOCM). */ KOCM?: string;
  Telefono?: string; Email?: string; Pais: 'MEX';
  DiasCredito: number; CreditoTotal: number; tipoCLiente: 'PUBLICO'; LVEN: string;
}

export function clienteBody(c: Customer): ClienteBody {
  const opt = (v?: string) => (v && v.trim() ? v.trim() : undefined);
  const body: ClienteBody = {
    Codigo: c.id, RFC: c.rfc, RazonSocial: c.name, Pais: 'MEX',
    // Alta de mostrador: público, sin crédito; el crédito y las listas especiales las autoriza el sistema actual.
    DiasCredito: 0, CreditoTotal: 0, tipoCLiente: 'PUBLICO', LVEN: PUBLIC_LVEN
  };
  const extra: Partial<ClienteBody> = {
    Direccion: opt(c.address), Estado: opt(c.state), KOCI: opt(c.stateCode), Municipio: opt(c.municipality), KOCM: opt(c.municipalityCode),
    Telefono: opt(c.phone), Email: opt(c.email)
  };
  for (const [k, v] of Object.entries(extra)) if (v !== undefined) (body as unknown as Record<string, unknown>)[k] = v;
  return body;
}
