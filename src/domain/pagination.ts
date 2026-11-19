export interface PageInfo { page: number; pages: number; from: number; to: number; total: number; offset: number }

/** Datos de una página (1-based); ajusta `page` al rango válido. */
export function pageInfo(total: number, page: number, size: number): PageInfo {
  const pages = Math.max(1, Math.ceil(total / size));
  const p = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  const offset = (p - 1) * size;
  return { page: p, pages, total, offset, from: total ? offset + 1 : 0, to: Math.min(total, offset + size) };
}

export const paginate = <T,>(items: readonly T[], page: number, size: number): T[] => {
  const { offset } = pageInfo(items.length, page, size);
  return items.slice(offset, offset + size);
};
