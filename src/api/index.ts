import { createApiClient } from './client';
import { createPosnbr } from './posnbr';
import { useCompany } from '../stores/company';
import { useSession } from '../stores/session';

export { ApiError } from './errors';
export { withRetry } from './retry';

/** `mock` usa el simulador local (pruebas/e2e); `api` habla con el backend real. */
export const API_MODE: 'mock' | 'api' = import.meta.env.VITE_API_MODE === 'api' ? 'api' : 'mock';

// Token solo en memoria: no se persiste en el navegador.
let token: string | null = null;
export const setToken = (t: string | null) => { token = t; };

export const api = createApiClient({ //posnbr
  baseURL: `${import.meta.env.VITE_API_URL ?? ''}/api/postol`,
  getToken: () => token,
  onUnauthorized: () => { token = null; useSession.getState().logout(); }
});
export const posnbr = createPosnbr(api);

/** Sucursal y bodega del backend que alimentan el catálogo: las de la modalidad del usuario; sin modalidad (mock) las del entorno. */
export const catalogSource = () => {
  const m = useSession.getState().user?.modality;
  return {
    companyId: useCompany.getState().companyId,
    kosu: m?.kosu ?? import.meta.env.VITE_POS_KOSU ?? '101',
    kobo: m?.kobo ?? import.meta.env.VITE_POS_KOBO ?? '101'
  };
};
