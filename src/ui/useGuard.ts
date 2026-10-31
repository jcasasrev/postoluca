import { useCallback, useRef, useState } from 'react';

/** Evita el doble registro: mientras una acción está en curso, los clics repetidos se ignoran. */
export function useGuard<A extends unknown[]>(fn: (...args: A) => Promise<void>): [(...args: A) => Promise<void>, boolean] {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const guarded = useCallback(async (...args: A) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      await fn(...args);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [fn]);
  return [guarded, busy];
}
