import { describe, expect, it } from 'vitest';
import { pageInfo, paginate } from './pagination';

describe('paginación', () => {
  const items = Array.from({ length: 123 }, (_, i) => i + 1);
  it('divide en páginas y calcula el rango mostrado', () => {
    expect(pageInfo(123, 1, 50)).toMatchObject({ pages: 3, from: 1, to: 50, offset: 0 });
    expect(pageInfo(123, 3, 50)).toMatchObject({ pages: 3, from: 101, to: 123 });
    expect(paginate(items, 3, 50)).toHaveLength(23);
  });
  it('ajusta páginas fuera de rango y maneja listas vacías', () => {
    expect(pageInfo(123, 99, 50).page).toBe(3);
    expect(pageInfo(123, 0, 50).page).toBe(1);
    expect(pageInfo(0, 1, 50)).toMatchObject({ pages: 1, from: 0, to: 0 });
    expect(paginate([], 1, 50)).toEqual([]);
  });
});
