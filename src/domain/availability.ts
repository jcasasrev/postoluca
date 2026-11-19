/** Un artículo cuenta como «con existencia» si es servicio (no maneja inventario) o tiene stock > 0 en la bodega indicada. */
export function hasStock(p: { service?: boolean; stock: Record<string, number> }, branch: string): boolean {
  return !!p.service || (p.stock[branch] ?? 0) > 0;
}
