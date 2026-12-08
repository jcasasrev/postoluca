import axios, { type AxiosAdapter, type AxiosInstance } from 'axios';
import { normalizeError } from './errors';

export interface ApiClientOptions {
  baseURL: string;
  timeout?: number;
  adapter?: AxiosAdapter;
  getToken?(): string | null;
  getCompanyId?(): string | null;
  onUnauthorized?(): void;
}

export function createApiClient(opts: ApiClientOptions): AxiosInstance {
  const client = axios.create({
    baseURL: opts.baseURL,
    timeout: opts.timeout ?? 15000,
    adapter: opts.adapter,
    // Evita la página intersticial de ngrok (devuelve HTML en lugar de JSON) al probar por túnel.
    headers: { 'ngrok-skip-browser-warning': 'true' },
  });
  client.interceptors.request.use((config) => {
    const token = opts.getToken?.();
    const company = opts.getCompanyId?.();
    if (token) config.headers.set('Authorization', `Bearer ${token}`);
    if (company) config.headers.set('X-Company-Id', company);
    return config;
  });
  client.interceptors.response.use(undefined, (e) => {
    const error = normalizeError(e);
    if (error.kind === 'unauthorized') opts.onUnauthorized?.();
    return Promise.reject(error);
  });
  return client;
}
