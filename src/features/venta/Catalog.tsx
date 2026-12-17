import { useEffect, useMemo, useRef, useState } from 'react';
import { repos } from '../../data/repositories';
import type { ProductRecord } from '../../data/types';
import { hasStock } from '../../domain/availability';
import { formatMoney } from '../../domain/money';
import { useCart } from '../../stores/cart';
import { useToast } from '../../stores/ui';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { isCashDiscountFamily } from '../../domain/cashDiscount';
import { cashDiscountRate } from '../../data/cashDiscountRate';
import { useCartTotals } from './useCartTotals';
import { useSaleContext } from './useSaleContext';

/** Imagen del producto; si no hay URL o falla la carga (p. ej. sin conexión), muestra el icono. */
function ProductImage({ url, icon, alt }: { url?: string; icon: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);
  if (!url || failed) return <Icon name={icon} className="product-icon" />;
  return <img className="product-img" src={url} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />;
}

const STOCK_KEY = 'pos.catalog.showOutOfStock';
const readShowOutOfStock = (): boolean => {
  try { return localStorage.getItem(STOCK_KEY) !== '0'; } catch { return true; } // por defecto se muestra todo
};

const PAGE = 60; // tarjetas por lote: con ~5000 artículos no se pinta todo el DOM de golpe

export function Catalog({ focusSignal }: { focusSignal: number }) {
  const ctx = useSaleContext();
  const show = useToast((s) => s.show);
  const add = useCart((s) => s.add);
  const [query, setQuery] = useState('');
  const [family, setFamily] = useState('Todas');
  const [all, setAll] = useState<ProductRecord[]>([]);
  const [visible, setVisible] = useState<ProductRecord[]>([]);
  const [familyNames, setFamilyNames] = useState<string[]>([]);
  const [shown, setShown] = useState(PAGE);
  const [showOutOfStock, setShowOutOfStock] = useState(readShowOutOfStock);
  const input = useRef<HTMLInputElement>(null);
  const [ask, setAsk] = useState<{ product: ProductRecord; pct: number } | null>(null);
  const { promos } = useCartTotals();
  const today = new Date().toISOString().slice(0, 10);
  const activePromo = promos.find((p) => today >= p.validFrom && today <= p.validTo);

  useEffect(() => {
    void repos.product.list(ctx.companyId).then(setAll);
    void repos.product.families(ctx.companyId).then(setFamilyNames);
  }, [ctx.companyId, focusSignal]);

  useEffect(() => {
    let alive = true;
    void repos.product.search(ctx.companyId, query, family).then((r) => alive && setVisible(r));
    return () => { alive = false; };
  }, [ctx.companyId, query, family, all]);

  useEffect(() => setShown(PAGE), [ctx.companyId, query, family, showOutOfStock]);

  const toggleOutOfStock = (on: boolean) => {
    setShowOutOfStock(on);
    try { localStorage.setItem(STOCK_KEY, on ? '1' : '0'); } catch { /* sin storage: solo vale en esta sesión */ }
  };

  const listed = useMemo(
    () => (showOutOfStock ? visible : visible.filter((p) => hasStock(p, ctx.branchKey))),
    [visible, showOutOfStock, ctx.branchKey]
  );
  const hiddenCount = visible.length - listed.length;

  useEffect(() => { input.current?.focus(); }, [focusSignal]);

  const families = useMemo(() => {
    const counts = new Map<string, number>();
    familyNames.forEach((n) => counts.set(n, 0));
    const base = showOutOfStock ? all : all.filter((p) => hasStock(p, ctx.branchKey));
    base.forEach((p) => counts.set(p.family, (counts.get(p.family) ?? 0) + 1));
    return [['Todas', base.length] as const, ...counts.entries()];
  }, [all, familyNames, showOutOfStock, ctx.branchKey]);

  const addNow = (p: ProductRecord, cashDiscount?: number) => {
    const r = add(p, { companyId: ctx.companyId, branch: ctx.branchKey, allowNoStock: ctx.allowNoStock }, cashDiscount);
    if (!r.ok && r.reason === 'stock') {
      show(`Stock insuficiente de ${p.name} en ${ctx.branch?.name} (${r.available} ${r.available === 1 ? 'disponible' : 'disponibles'}).`, 'warn');
    }
    if (!r.ok && r.reason === 'company') show('El carrito no puede mezclar empresas.', 'warn');
    return r.ok;
  };

  /** Agrega el producto. Una bici (familia BICI) que aún no está en el ticket, con descuento por efectivo vigente, primero pregunta la forma de pago. */
  const addProduct = async (p: ProductRecord): Promise<boolean> => {
    const inCart = useCart.getState().lines.some((l) => l.productId === p.id);
    if (inCart || !isCashDiscountFamily(p)) return addNow(p);
    const pct = await cashDiscountRate();
    if (pct <= 0) return addNow(p);
    setAsk({ product: p, pct });
    return true; // la pregunta se encarga de agregarlo
  };

  const answer = (cash: boolean) => {
    if (!ask) return;
    setAsk(null);
    addNow(ask.product, cash ? ask.pct : undefined);
    input.current?.focus();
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
              if (e.key === 'Enter' && listed[0]) { e.preventDefault(); void addProduct(listed[0]).then((ok) => { if (ok) setQuery(''); }); }
              if (e.key === 'Escape') setQuery('');
            }}
          />
          <kbd>/</kbd>
        </label>
        <button className="btn btn-outline scan-btn" onClick={() => { show('Lector listo. Escanea un código de barras o busca por SKU.'); input.current?.focus(); }}>
          <Icon name="i-scan" />Escanear
        </button>
        <label className="switch-label stock-toggle">
          <span>Mostrar sin existencia</span>
          <span className="switch"><input type="checkbox" checked={showOutOfStock} onChange={(e) => toggleOutOfStock(e.target.checked)} aria-label="Mostrar artículos sin existencia" /><span className="switch-track" aria-hidden="true" /></span>
        </label>
      </div>

      <div className="family-bar" role="group" aria-label="Filtrar por familia">
        {families.map(([name, count]) => (
          <button key={name} className={'chip' + (family === name ? ' is-active' : '')} onClick={() => setFamily(name)}>
            {name}<span className="chip-count">{count}</span>
          </button>
        ))}
      </div>

      <div className="product-grid" aria-live="polite">
        {listed.slice(0, shown).map((p) => {
          const stock = p.stock[ctx.branchKey];
          const low = !p.service && stock <= p.min;
          const label = p.service ? 'Servicio' : stock <= 0 ? 'Agotado' : `${stock} en stock`;
          return (
            <button key={p.id} className="product-card" data-product={p.id} aria-label={`Agregar ${p.name}`} onClick={() => void addProduct(p)}>
              <span className="product-visual">
                <span className={'stock-chip' + (p.service ? ' service' : low ? ' low' : '')}>{label}</span>
                <ProductImage url={p.imageUrl} icon={p.icon} alt={p.name} />
              </span>
              <span className="product-body">
                <span className="product-family">{p.sku}</span>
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

      {listed.length > shown && (
        <button className="btn btn-outline load-more" onClick={() => setShown((n) => n + PAGE)}>
          Ver más ({listed.length - shown} restantes)
        </button>
      )}

      {listed.length === 0 && (
        <div className="empty-catalog">
          <Icon name="i-search" />
          <h3>Sin resultados</h3>
          <p>{hiddenCount > 0 ? `Hay ${hiddenCount} ${hiddenCount === 1 ? 'artículo sin existencia oculto' : 'artículos sin existencia ocultos'}.` : 'Prueba con otro nombre, SKU o familia.'}</p>
          {hiddenCount > 0 && <button className="btn btn-outline btn-sm" onClick={() => toggleOutOfStock(true)}>Mostrar sin existencia</button>}
          <button className="btn btn-outline btn-sm" onClick={() => { setQuery(''); setFamily('Todas'); input.current?.focus(); }}>Limpiar búsqueda</button>
        </div>
      )}

      <Modal
        open={!!ask} onClose={() => { setAsk(null); input.current?.focus(); }} title="¿El pago es en efectivo o débito?" className="confirm-modal"
        sub={ask ? `${ask.product.name}: con efectivo o tarjeta de débito tiene ${ask.pct}% de descuento.` : undefined}
        footer={<>
          <button className="btn btn-outline" id="cashDiscountNo" onClick={() => answer(false)}>No, precio normal</button>
          <button className="btn btn-primary" id="cashDiscountYes" autoFocus onClick={() => answer(true)}>Sí, aplicar {ask?.pct ?? 0}% de descuento</button>
        </>}
      >
        <span />
      </Modal>

      <div className="catalog-foot">
        <span><kbd>/</kbd> buscar</span><span><kbd>F2</kbd> cobrar</span><span><kbd>F3</kbd> pendiente</span>
        <span><kbd>F4</kbd> nueva</span><span><kbd>Esc</kbd> cerrar</span>
        <span className="catalog-foot-right">Catálogo de <span>{ctx.company?.short}</span></span>
      </div>
    </div>
  );
}
