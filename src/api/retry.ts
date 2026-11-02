import { ApiError } from './errors';

export interface RetryOptions {
  retries?: number;
  baseMs?: number;
  sleep?(ms: number): Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Reintenta con backoff exponencial solo errores de red y 5xx; 4xx y rechazos del sistema actual son definitivos. */
export async function withRetry<T>(fn: () => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const { retries = 3, baseMs = 300, sleep = defaultSleep } = opts;
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      const retryable = e instanceof ApiError && (e.kind === 'network' || e.kind === 'server');
      if (!retryable || attempt >= retries) throw e;
      await sleep(baseMs * 2 ** attempt);
    }
  }
}
