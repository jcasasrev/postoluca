import { create } from 'zustand';

export type ViewKey =
  | 'venta' | 'turno' | 'inventario' | 'devoluciones' | 'pagos' | 'reportes' | 'facturacion' | 'intercompany';

export const VIEW_TITLES: Record<ViewKey, string> = {
  venta: 'Venta', turno: 'Turno y caja', inventario: 'Inventario', devoluciones: 'Devoluciones',
  pagos: 'Pagos y cobranza', reportes: 'Reportes', facturacion: 'Facturación', intercompany: 'Intercompany'
};

interface UiState {
  view: ViewKey;
  setView(view: ViewKey): void;
  outboxOpen: boolean;
  setOutboxOpen(open: boolean): void;
}

export const useUi = create<UiState>((set) => ({
  view: 'venta', setView: (view) => set({ view }),
  outboxOpen: false, setOutboxOpen: (outboxOpen) => set({ outboxOpen })
}));

export interface ToastItem { id: number; message: string; variant?: 'warn' | 'error' }
interface ToastState {
  toasts: ToastItem[];
  show(message: string, variant?: ToastItem['variant']): void;
}
let toastId = 0;

export const useToast = create<ToastState>((set) => ({
  toasts: [],
  show(message, variant) {
    const id = ++toastId;
    set((s) => ({ toasts: [...s.toasts, { id, message, variant }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 3600);
  }
}));
