import { pageInfo } from '../domain/pagination';
import { Icon } from './Icon';

interface Props {
  total: number; page: number; size: number; sizes?: number[];
  onPage(p: number): void; onSize?(s: number): void; label?: string;
}

/** Paginador de tablas: rango mostrado, anterior/siguiente y tamaño de página. */
export function Pagination({ total, page, size, sizes = [25, 50, 100], onPage, onSize, label = 'artículos' }: Props) {
  const info = pageInfo(total, page, size);
  return (
    <nav className="pager" aria-label="Paginación">
      <span className="pager-range">{info.from.toLocaleString('es-MX')}–{info.to.toLocaleString('es-MX')} de {total.toLocaleString('es-MX')} {label}</span>
      <div className="pager-controls">
        {onSize && (
          <label className="pager-size"><span>Filas</span>
            <select value={size} aria-label="Filas por página" onChange={(e) => onSize(Number(e.target.value))}>
              {sizes.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
        )}
        <button type="button" className="btn btn-outline btn-sm" disabled={info.page <= 1} onClick={() => onPage(info.page - 1)} aria-label="Página anterior"><Icon name="i-chevron-down" className="pager-prev" /></button>
        <span className="pager-page">Página {info.page} de {info.pages}</span>
        <button type="button" className="btn btn-outline btn-sm" disabled={info.page >= info.pages} onClick={() => onPage(info.page + 1)} aria-label="Página siguiente"><Icon name="i-chevron-down" className="pager-next" /></button>
      </div>
    </nav>
  );
}
