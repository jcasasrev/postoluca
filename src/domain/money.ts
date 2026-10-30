const nf = new Intl.NumberFormat('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatMoney(cents: number): string {
  const safe = Number.isFinite(cents) ? Math.round(cents) : 0;
  return (safe < 0 ? '-' : '') + '$' + nf.format(Math.abs(safe) / 100);
}

export function splitIva(totalCents: number): { subtotal: number; iva: number } {
  const iva = Math.round(totalCents - totalCents / 1.16);
  return { subtotal: totalCents - iva, iva };
}

export function toCents(input: string): number {
  const n = Number.parseFloat(String(input).replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
}
