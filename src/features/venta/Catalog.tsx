import { useEffect, useMemo, useRef, useState } from 'react';
import { repos } from '../../data/repositories';
import type { ProductRecord } from '../../data/types';
import { formatMoney } from '../../domain/money';
import { useCart } from '../../stores/cart';
import { useToast } from '../../stores/ui';
import { Icon } from '../../ui/Icon';
import { useCartTotals } from './useCartTotals';
import { useSaleContext } from './useSaleContext';

export function Catalog({ focusSignal }: { focusSignal: number }) {
  const ctx = useSaleContext();
  const show = useToast((s) => s.show);
  const add = useCart((s) => s.add);
  const [query, setQuery] = useState('');
  const [family, setFamily] = useState('Todas');
  const [all, setAll] = useState<ProductRecord[]>([]);
  const [visible, setVisible] = useState<ProductRecord[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const { promos } = useCartTotals();
  const today = new Date().toISOString().slice(0, 10);
  const activePromo = promos.find((p) => today >= p.validFrom && today <= p.validTo);

  useEffect(() => {
    void repos.product.list(ctx.companyId).then(setAll);
  }, [ctx.companyId, focusSignal]);

  useEffect(() => {
    let alive = true;
    void repos.product.search(ctx.companyId, query, family).then((r) => alive && setVisible(r));
    return () => { alive = false; };
  }, [ctx.companyId, query, family, all]);

  useEffect(() => { input.current?.focus(); }, [focusSignal]);

  const families = useMemo(() => {
    const counts = new Map<string, number>();
    all.forEach((p) => counts.set(p.family, (counts.get(p.family) ?? 0) + 1));
    return [['Todas', all.length] as const, ...counts.entries()];
  }, [all]);

  const addProduct = (p: ProductRecord) => {
    const r = add(p, { companyId: ctx.companyId, branch: ctx.branchKey, allowNoStock: ctx.allowNoStock });
    if (!r.ok && r.reason === 'stock') {
      show(`Stock insuficiente de ${p.name} en ${ctx.branch?.name} (${r.available} ${r.available === 1 ? 'disponible' : 'disponibles'}).`, 'warn');
    }
    if (!r.ok && r.reason === 'company') show('El carrito no puede mezclar empresas.', 'warn');
  };

  return (
    <div className="catalog">
      <div className="catalog-head">
        <div>
          <h2 className="display-md">Mostrador</h2>
          <p className="lede">Busca, escanea o toca un producto para sumarlo al ticket.</p>
        </div>
        <div className="promo-chip">
          <Icon name="i-tag" />
          <span><strong>Promo vigente</strong><br /><span id="promoText">{activePromo ? `${activePromo.title} hasta el ${new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' }).format(new Date(activePromo.validTo + 'T12:00:00'))}` : 'Sin promociones vigentes'}</span></span>
        </div>
      </div>

      <div className="search-row">
        <label className="search-field">
          <Icon name="i-search" />
          <input
            ref={input} id="productSearch" type="search" value={query} autoComplete="off" aria-label="Buscar producto"
            placeholder="Buscar producto, SKU o código de barras"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && visible[0]) { e.preventDefault(); addProduct(visible[0]); }
              if (e.key === 'Escape') setQuery('');
            }}
          />
          <kbd>/</kbd>
        </label>
        <button className="btn btn-outline scan-btn" onClick={() => { show('Lector listo. Escanea un código de barras o busca por SKU.'); input.current?.focus(); }}>
          <Icon name="i-scan" />Escanear
        </button>
      </div>

      <div className="family-bar" role="group" aria-label="Filtrar por familia">
        {families.map(([name, count]) => (
          <button key={name} className={'chip' + (family === name ? ' is-active' : '')} onClick={() => setFamily(name)}>
            {name}<span className="chip-count">{count}</span>
          </button>
        ))}
      </div>

      <div className="product-grid" aria-live="polite">
        {visible.map((p) => {
          const stock = p.stock[ctx.branchKey];
          const low = !p.service && stock <= p.min;
          const label = p.service ? 'Servicio' : stock === 0 ? 'Agotado' : `${stock} en stock`;
          return (
            <button key={p.id} className="product-card" data-product={p.id} aria-label={`Agregar ${p.name}`} onClick={() => addProduct(p)}>
              <span className="product-visual">
                <span className={'stock-chip' + (p.service ? ' service' : low ? ' low' : '')}>{label}</span>
                <Icon name={p.icon} className="product-icon" />
              </span>
              <span className="product-body">
                <span className="product-family">{p.family}</span>
                <span className="product-name">{p.name}</span>
                <span className="product-foot">
                  <span className="price">{formatMoney(p.price)}<small>IVA inc.</small></span>
                  <span className="add-btn" aria-hidden="true"><Icon name="i-plus" /></span>
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {visible.length === 0 && (
        <div className="empty-catalog">
          <Icon name="i-search" />
          <h3>Sin resultados</h3>
          <p>Prueba con otro nombre, SKU o familia.</p>
          <button className="btn btn-outline btn-sm" onClick={() => { setQuery(''); setFamily('Todas'); input.current?.focus(); }}>Limpiar búsqueda</button>
        </div>
      )}

      <div className="catalog-foot">
        <span><kbd>/</kbd> buscar</span><span><kbd>F2</kbd> cobrar</span><span><kbd>F3</kbd> pendiente</span>
        <span><kbd>F4</kbd> nueva</span><span><kbd>Esc</kbd> cerrar</span>
        <span className="catalog-foot-right">Catálogo de <span>{ctx.company?.short}</span></span>
      </div>
    </div>
  );
}
