import { create } from 'zustand';
import { TICKET_COLUMNS } from '../domain/ticket';
import { printer, type PrinterStatus } from '../data/printer';

interface PrinterState extends PrinterStatus {
  queued: number;
  /** Ancho del papel informado por el servicio (default 48). */
  columns: number;
  refresh(): Promise<void>;
  /** Reintenta la cola y refresca el estado; devuelve cuántos trabajos imprimió. */
  retry(): Promise<number>;
}

export const usePrinter = create<PrinterState>((set, get) => ({
  state: 'unknown',
  queued: printer.queueLength(),
  columns: TICKET_COLUMNS,
  async refresh() {
    const s = await printer.status();
    set({ ...s, columns: s.columns ?? get().columns, queued: printer.queueLength() });
    // Al volver la impresora, lo atorado sale solo.
    if (s.state === 'ready' && printer.queueLength() > 0) await get().retry();
  },
  async retry() {
    const n = await printer.retry();
    const s = await printer.status();
    set({ ...s, columns: s.columns ?? get().columns, queued: printer.queueLength() });
    return n;
  }
}));

export const PRINTER_LABEL: Record<PrinterStatus['state'], string> = {
  ready: 'lista', offline: 'sin conexión', unavailable: 'servicio apagado', unknown: 'verificando'
};
