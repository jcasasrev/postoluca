import { createApiClient } from './client';
import { useCompany } from '../stores/company';
import { useSession } from '../stores/session';

export { ApiError } from './errors';
export { withRetry } from './retry';

/** `mock` usa el simulador local (pruebas/e2e); `api` envía la cola al backend real. */
export const API_MODE: 'mock' | 'api' = import.meta.env.VITE_API_MODE === 'api' ? 'api' : 'mock';

// Token solo en memoria: no se persiste en el navegador.
let token: string | null = null;
export const setToken = (t: string | null) => { token = t; };

export const api = createApiClient({
  baseURL: import.meta.env.VITE_API_URL ?? '',
  getToken: () => token,
  getCompanyId: () => useCompany.getState().companyId ?? null,
  onUnauthorized: () => { token = null; useSession.getState().logout(); }
});
