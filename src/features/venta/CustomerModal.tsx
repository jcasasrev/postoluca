import { useEffect, useState } from 'react';
import { ulid } from 'ulid';
import { repos } from '../../data/repositories';
import { norm } from '../../data/seed/helpers';
import type { Customer } from '../../data/types';
import { formatMoney } from '../../domain/money';
import { useCart } from '../../stores/cart';
import { useToast } from '../../stores/ui';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { useSaleContext } from './useSaleContext';

const PAGE = 60; // con miles de clientes no se pinta todo el DOM de golpe

export function CustomerModal({ open, onClose }: { open: boolean; onClose(): void }) {
  const { companyId } = useSaleContext();
  const { customerId, setCustomer, selectCustomer } = useCart();
  const show = useToast((s) => s.show);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: '', rfc: '', phone: '' });
  const [error, setError] = useState('');
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    if (open) void repos.customer.list(companyId).then(setCustomers);
    if (!open) { setCreating(false); setQuery(''); setError(''); setShown(PAGE); }
  }, [open, companyId]);

  const q = norm(query);
  const filtered = customers.filter((c) => !q || norm(`${c.name} ${c.rfc} ${c.phone ?? ''} ${c.id}`).includes(q));
  useEffect(() => setShown(PAGE), [query]);

  const save = async () => {
    if (!form.name.trim()) { setError('Escribe el nombre o razón social.'); return; }
    const c: Customer = {
      id: 'n' + ulid().slice(-6), companyId, name: form.name.trim(), rfc: form.rfc.trim().toUpperCase(),
      phone: form.phone.trim() || undefined, creditLimit: null, terms: 'Sin crédito', balance: 0
    };
    await repos.customer.save(c);
    setCustomer(c.id);
    show(`Cliente ${c.name} guardado.`);
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={creating ? 'Nuevo cliente' : 'Cliente de la venta'} sub="El cliente y su crédito pertenecen a la empresa activa.">
      {!creating ? (
        <div>
          <div className="customer-toolbar">
            <span>Selecciona un cliente existente.</span>
            <button className="btn btn-outline btn-sm" onClick={() => setCreating(true)}><Icon name="i-plus" />Nuevo cliente</button>
          </div>
          <label className="search-field modal-search">
            <Icon name="i-search" />
            <input type="search" placeholder="Buscar por nombre, RFC o código" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <div className="customer-list">
            {filtered.slice(0, shown).map((c) => {
              const initials = c.id === 'public' ? 'PG' : c.name.split(' ').slice(0, 2).map((w) => w[0]).join('');
              return (
                <button key={c.id} className={'customer-item' + (c.id === customerId ? ' is-selected' : '')} onClick={() => { void selectCustomer(companyId, c.id); onClose(); }}>
                  <span className="customer-avatar">{initials}</span>
                  <div><strong>{c.name}</strong><span>{c.rfc || 'Sin RFC'}{c.id !== 'public' && /^[A-Z0-9-]+$/.test(c.id) ? '  ' + c.id : ''}{c.phone ? '  ' + c.phone : ''}</span></div>
                  <span className="customer-credit">
                    {c.creditLimit == null ? c.terms : <>{c.terms}<br />{formatMoney(c.creditLimit - c.balance)} disponibles</>}
                  </span>
                </button>
              );
            })}
            {filtered.length > shown && (
              <button className="btn btn-outline load-more" onClick={() => setShown((n) => n + PAGE)}>Ver más ({filtered.length - shown} restantes)</button>
            )}
            {filtered.length === 0 && <p className="empty-line">Sin clientes que coincidan con la búsqueda.</p>}
          </div>
        </div>
      ) : (
        <div>
          <div className="form-grid">
            <label className="field field-full"><span>Nombre o razón social</span>
              <input className="text-input" value={form.name} placeholder="Ej. Taller La Cadena" autoComplete="off" onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </label>
            <label className="field"><span>RFC</span>
              <input className="text-input" value={form.rfc} maxLength={13} placeholder="Opcional para ticket" autoComplete="off" onChange={(e) => setForm({ ...form, rfc: e.target.value })} />
            </label>
            <label className="field"><span>Teléfono</span>
              <input className="text-input" value={form.phone} type="tel" placeholder="55 0000 0000" autoComplete="off" onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </label>
          </div>
          {error && <p className="login-message" role="alert">{error}</p>}
          <p className="inline-note"><Icon name="i-info" />El teléfono permite dar seguimiento al apartado. El RFC es necesario para facturar.</p>
          <footer className="modal-actions">
            <button className="btn btn-outline" onClick={() => setCreating(false)}>Volver</button>
            <button className="btn btn-primary" onClick={save}>Guardar cliente</button>
          </footer>
        </div>
      )}
    </Modal>
  );
}
