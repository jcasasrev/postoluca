import { useEffect, useState } from 'react';
import { repos } from '../../data/repositories';
import type { Customer, ProductRecord } from '../../data/types';
import { formatMoney, splitIva } from '../../domain/money';
import { useCart } from '../../stores/cart';
import { useToast } from '../../stores/ui';
import { Icon } from '../../ui/Icon';
import { priceListLabel } from '../../domain/customerPricing';
import { useCartTotals } from './useCartTotals';
import { useSaleContext } from './useSaleContext';
import { COBRAR_VISIBLE } from './saleMode';

export interface TicketActions {
  onPay(): void;
  /** Enviar a caja: registra la venta sin pago (ocupa el lugar de Cobrar mientras esté oculto). */
  onSendToCaja(): void;
  onLayaway(): void;
  onCredit(): void;
  onPark(): void;
  onNewSale(): void;
  onCustomer(): void;
  onPending(): void;
}

/** `open`/`onClose`: en pantallas chicas el ticket es un cajón que se abre desde la barra de cobro; en grandes siempre está visible. */
export function TicketRail({ actions, folioKey, pendingCount, open = false, onClose }: { actions: TicketActions; folioKey: number; pendingCount: number; open?: boolean; onClose?: () => void }) {
  const ctx = useSaleContext();
  const show = useToast((s) => s.show);
  const { lines, customerId, pricing, changeQty, remove } = useCart();
  const [products, setProducts] = useState<Map<string, ProductRecord>>(new Map());
  const [customer, setCustomer] = useState<Customer | undefined>();
  const [folio, setFolio] = useState('');

  useEffect(() => {
    void repos.product.list(ctx.companyId).then((l) => setProducts(new Map(l.map((p) => [p.id, p]))));
  }, [ctx.companyId, folioKey]);
  useEffect(() => {
    void repos.customer.byId(ctx.companyId, customerId).then(setCustomer);
  }, [ctx.companyId, customerId, pricing]); // pricing cambia al reconsultar al cliente
  useEffect(() => {
    void repos.folio.peek(ctx.companyId, ctx.branchKey, 'sale').then(setFolio);
  }, [ctx.companyId, ctx.branchKey, folioKey]);

  const { total, discount } = useCartTotals();
  const { subtotal, iva } = splitIva(total);
  const listDiscount = lines.reduce((s, l) => s + (l.listPrice && l.listPrice > l.unitPrice ? l.qty * (l.listPrice - l.unitPrice) : 0), 0);
  const empty = lines.length === 0;
  const available = customer?.creditLimit == null ? null : customer.creditLimit - customer.balance;

  const step = (productId: string, delta: number) => {
    const p = products.get(productId);
    const stock = p && !p.service && !ctx.allowNoStock ? p.stock[ctx.branchKey] : null;
    const r = changeQty(productId, delta, stock);
    if (!r.ok && r.reason === 'stock') show(`Stock insuficiente de ${p?.name} (${r.available} disponibles).`, 'warn');
  };

  return (
    <aside className={'ticket-rail' + (open ? ' is-open' : '')} aria-label="Ticket de venta" onClick={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div className="ticket-paper">
        <button className="icon-btn ticket-close" aria-label="Cerrar ticket" onClick={onClose}><Icon name="i-x" /></button>
        <div className="ticket-head">
          <div>
            <p className="ticket-label">Venta en curso</p>
            <p className="ticket-folio">{folio}</p>
            <button className="pending-link" onClick={actions.onPending}>
              <Icon name="i-clock" /><span>Ventas pendientes</span><b>{pendingCount}</b>
            </button>
          </div>
        </div>
        <div className="ticket-meta">
          <span>{ctx.branch?.register}, turno {ctx.shift?.number}</span>
          <span>{ctx.user.name}</span>
        </div>

        <button className="ticket-customer" onClick={actions.onCustomer}>
          <span className="customer-icon"><Icon name="i-user" /></span>
          <span className="ticket-customer-text">
            <span className="ticket-customer-label">Cliente</span>
            <span className="ticket-customer-name">{customer?.name ?? 'Público en general'}{priceListLabel(pricing) && <b className="price-list-tag"> · {priceListLabel(pricing)}</b>}</span>
            <span className="ticket-customer-meta">
              {customer?.rfc ? customer.rfc + ', ' : ''}
              {available === null ? customer?.terms ?? 'Sin RFC' : `${customer?.terms}, ${formatMoney(available)} disp.`}
            </span>
          </span>
          <Icon name="i-chevron-down" className="chev" />
        </button>

        {!empty && (
          <div className="ticket-lines">
            {lines.map((l) => {
              const p = products.get(l.productId);
              return (
                <div key={l.productId} className="ticket-line">
                  <div className="ticket-line-top">
                    <span className="ticket-line-name">{p?.name ?? l.productId}</span>
                    <span className="ticket-line-amount">{formatMoney(l.unitPrice * l.qty)}</span>
                  </div>
                  <div className="ticket-line-meta">
                    <span className="ticket-unit">{p?.sku}</span>
                    <span className="qty-stepper">
                      <button className="qty-btn" aria-label="Quitar una unidad" disabled={l.qty <= 1} onClick={() => step(l.productId, -1)}><Icon name="i-minus" /></button>
                      <span className="qty-value">{l.qty}</span>
                      <button className="qty-btn" aria-label="Agregar una unidad" onClick={() => step(l.productId, 1)}><Icon name="i-plus" /></button>
                    </span>
                    <span className="ticket-unit">{l.listPrice && l.listPrice > l.unitPrice && <s>{formatMoney(l.listPrice)} </s>}{formatMoney(l.unitPrice)}</span>
                    <button className="ticket-remove" aria-label="Quitar del ticket" onClick={() => remove(l.productId)}><Icon name="i-trash" /></button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {empty && (
          <div className="ticket-empty">
            <Icon name="i-bike" />
            <p>El ticket está vacío</p>
            <span>Escanea un código o toca un producto.</span>
          </div>
        )}

        <div className="ticket-foot">
          {listDiscount > 0 && <div className="summary-row" id="listDiscountRow"><span>Descuento {priceListLabel(pricing).toLowerCase()} (aplicado)</span><strong>−{formatMoney(listDiscount)}</strong></div>}
          {discount > 0 && <div className="summary-row" id="promoRow"><span>Descuento por promoción</span><strong>−{formatMoney(discount)}</strong></div>}
          <div className="summary-row"><span>Subtotal</span><strong>{formatMoney(subtotal)}</strong></div>
          <div className="summary-row"><span>IVA 16% incluido</span><strong>{formatMoney(iva)}</strong></div>
          <div className="summary-total">
            <div><span className="total-label">Total</span><div className="total-tax">Precios con IVA incluido</div></div>
            <strong className="total-amount">{formatMoney(total)}</strong>
          </div>
          {COBRAR_VISIBLE ? (
            <button className="pay-btn" id="payBtn" disabled={empty || total <= 0} onClick={actions.onPay}>
              <span>Cobrar</span><span className="key">F2</span>
            </button>
          ) : (
            <button className="pay-btn" id="sendCajaBtn" disabled={empty || total <= 0} onClick={actions.onSendToCaja}>
              <span>Enviar a caja</span><span className="key">F2</span>
            </button>
          )}
          <div className="pay-secondary">
            <button className="btn" disabled={empty} onClick={actions.onLayaway}><Icon name="i-calendar" />Apartado</button>
            <button className="btn" disabled={empty} onClick={actions.onCredit}><Icon name="i-card" />Crédito</button>
            <button className="btn" disabled={empty} onClick={actions.onPark}><Icon name="i-clock" />Pendiente<span className="key-inline">F3</span></button>
            <button className="btn" onClick={actions.onNewSale}><Icon name="i-plus" />Nueva venta<span className="key-inline">F4</span></button>
          </div>
          <p className="ticket-note">Precios con IVA incluido. Ticket térmico de 75 mm.<br />El ticket no sustituye al CFDI.</p>
        </div>
      </div>
    </aside>
  );
}
