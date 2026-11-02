import axios from 'axios';
import { REJECTIONS, type LegacyRejection } from '../data/legacySim';

export type ApiErrorKind = 'network' | 'unauthorized' | 'rejected' | 'server' | 'client';

export class ApiError extends Error {
  constructor(
    readonly kind: ApiErrorKind,
    message: string,
    readonly status?: number,
    readonly rejection?: LegacyRejection
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const isRejectionCode = (c: unknown): c is LegacyRejection['code'] => typeof c === 'string' && c in REJECTIONS;

/** Convierte cualquier error de Axios en un ApiError sin filtrar detalles del backend. */
export function normalizeError(e: unknown): ApiError {
  if (e instanceof ApiError) return e;
  if (!axios.isAxiosError(e) || !e.response) return new ApiError('network', 'Sin conexión con el servidor.');
  const { status, data } = e.response;
  if (status === 401) return new ApiError('unauthorized', 'Sesión no válida o expirada.', status);
  if (status >= 500) return new ApiError('server', 'El servidor no pudo procesar la solicitud.', status);
  const code = (data as { code?: unknown } | undefined)?.code;
  if ((status === 409 || status === 422) && isRejectionCode(code)) {
    return new ApiError('rejected', REJECTIONS[code].message, status, REJECTIONS[code]);
  }
  return new ApiError('client', 'La solicitud no es válida.', status);
}
