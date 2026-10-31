import { useEffect } from 'react';
import { useConnection } from '../stores/connection';
import { syncNow } from './sync';

/** Al recuperar la conexión, la outbox se drena sola (AGENTS.md §14.3: la sincronización se reintenta automáticamente). */
export function useAutoSync(): void {
  useEffect(() => {
    let was = useConnection.getState().online;
    return useConnection.subscribe((s) => {
      if (s.online && !was && s.pending > 0) void syncNow();
      was = s.online;
    });
  }, []);
}
