/** Adaptador simulado del servicio local de impresión ESC/POS (puerto 4888, AGENTS.md §8.5). */
let available = true;
let queue: string[][] = [];
let last: string[] | null = null;

export const printer = {
  async print(lines: string[]): Promise<{ ok: boolean; queued: boolean }> {
    if (!available) {
      queue.push(lines);
      return { ok: false, queued: true };
    }
    last = lines;
    return { ok: true, queued: false };
  },
  /** Reintenta los trabajos atorados; devuelve cuántos imprimió. */
  async retry(): Promise<number> {
    if (!available) return 0;
    const count = queue.length;
    if (count) last = queue[count - 1];
    queue = [];
    return count;
  },
  setAvailable(value: boolean) { available = value; },
  isAvailable: () => available,
  queueLength: () => queue.length,
  lastTicket: () => last,
  reset() { available = true; queue = []; last = null; }
};
