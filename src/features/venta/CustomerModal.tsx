import { useEffect, useRef, useState } from 'react';
import { ulid } from 'ulid';
import { API_MODE, posnbr } from '../../api';
import { createCustomer } from '../../data/customerService';
import { repos } from '../../data/repositories';
import { norm } from '../../data/seed/helpers';
import type { Customer } from '../../data/types';
import { formatMoney } from '../../domain/money';
import { useCart } from '../../stores/cart';
import { useToast } from '../../stores/ui';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { useSaleContext } from './useSaleContext';
import { useGeo } from './useGeo';

/** RFC genérico de público en general: valor por defecto del alta. */
const GENERIC_RFC = 'XAXX010101000';
const EMPTY_FORM = { code: '', name: '', rfc: GENERIC_RFC, phone: '', email: '', address: '', state: '', stateCode: '', municipality: '', municipalityCode: '' };
const PAGE = 60; // con miles de clientes no se pinta todo el DOM de golpe

export function CustomerModal({ open, onClose }: { open: boolean; onClose(): void }) {
  const { companyId } = useSaleContext();
  const { customerId, setCustomer, selectCustomer } = useCart();
  const show = useToast((s) => s.show);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const geo = useGeo(open && creating, form.stateCode);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const attempt = useRef<{ autoCode: string; key: string } | null>(null);
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    if (open) void repos.customer.list(companyId).then(setCustomers);
    if (!open) { setCreating(false); setQuery(''); setError(''); setShown(PAGE); setForm(EMPTY_FORM); attempt.current = null; }
  }, [open, companyId]);

  const q = norm(query);
  const filtered = customers.filter((c) => !q || norm(`${c.name} ${c.rfc} ${c.phone ?? ''} ${c.id}`).includes(q));
  useEffect(() => setShown(PAGE), [query]);

  const save = async () => {
    if (!form.name.trim()) { setError('Escribe el nombre o razón social.'); return; }
    const code = form.code.trim().toUpperCase();
    if (code && !/^[A-Z0-9-]+$/.test(code)) { setError('El código solo puede llevar letras, números y guiones.'); return; }
    if (code && (code === 'PUBLIC' || customers.some((x) => x.id.toUpperCase() === code))) { setError(`Ya existe un cliente con el código ${code}.`); return; }
    const email = form.email.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError('El correo electrónico no es válido.'); return; }
    const rfc = form.rfc.trim().toUpperCase() || GENERIC_RFC;
    // Código y Idempotency-Key estables entre reintentos del mismo formulario (un timeout no duplica el alta).
    attempt.current ??= { autoCode: 'n' + ulid().slice(-6), key: ulid() };
    const c: Customer = {
      id: code || attempt.current.autoCode, companyId, name: form.name.trim(), rfc,
      phone: form.phone.trim() || undefined, email: email || undefined, address: form.address.trim() || undefined,
      municipality: form.municipality.trim() || undefined, state: form.state.trim() || undefined,
      municipalityCode: form.municipalityCode || undefined, stateCode: form.stateCode || undefined,
      creditLimit: null, terms: 'Sin crédito', balance: 0
    };
    setSaving(true); setError('');
    try {
      const r = await createCustomer(c, { mode: API_MODE, send: (b, k) => posnbr.crearCliente(b, k), idempotencyKey: attempt.current.key });
      if (!r.ok) { setError(r.message); if (!r.retryable) attempt.current = null; return; }
      attempt.current = null;
      setCustomer(c.id);
      show(API_MODE === 'api' ? `Cliente ${c.name} guardado en el servidor.` : `Cliente ${c.name} guardado.`);
      onClose();
    } finally { setSaving(false); }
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
            <label className="field"><span>Código</span>
              <input className="text-input" value={form.code} maxLength={12} placeholder="Opcional (se genera solo)" autoComplete="off" onChange={(e) => setForm({ ...form, code: e.target.value })} />
            </label>
            <label className="field field-full"><span>Nombre o razón social</span>
              <input className="text-input" value={form.name} placeholder="Ej. Taller La Cadena" autoComplete="off" onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </label>
            <label className="field"><span>RFC</span>
              <input className="text-input" value={form.rfc} maxLength={13} placeholder={GENERIC_RFC} autoComplete="off" onChange={(e) => setForm({ ...form, rfc: e.target.value })} />
            </label>
            <label className="field field-full"><span>Correo electrónico</span>
              <input className="text-input" type="email" value={form.email} placeholder="cliente@correo.com" autoComplete="off" onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </label>
            <label className="field field-full"><span>Dirección</span>
              <input className="text-input" value={form.address} placeholder="Calle, número y colonia" autoComplete="off" onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </label>
            <label className="field"><span>Estado</span>
              {geo.estadosStatus === 'error' ? (
                // Sin lista (sin red o modo mock): texto libre para no bloquear el alta.
                <input className="text-input" value={form.state} autoComplete="off" onChange={(e) => setForm({ ...form, state: e.target.value })} />
              ) : (
                <select className="text-input" value={form.stateCode} disabled={geo.estadosStatus !== 'ok'}
                  onChange={(e) => setForm({ ...form, stateCode: e.target.value, state: geo.estados.find((s) => s.code === e.target.value)?.name ?? '', municipality: '', municipalityCode: '' })}>
                  <option value="">{geo.estadosStatus === 'loading' ? 'Cargando…' : 'Selecciona un estado'}</option>
                  {geo.estados.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
                </select>
              )}
            </label>
            <label className="field"><span>Municipio</span>
              {geo.estadosStatus === 'error' || geo.municipiosStatus === 'error' ? (
                <input className="text-input" value={form.municipality} autoComplete="off" onChange={(e) => setForm({ ...form, municipality: e.target.value, municipalityCode: '' })} />
              ) : (
                <select className="text-input" value={form.municipalityCode} disabled={!form.stateCode || geo.municipiosStatus !== 'ok'}
                  onChange={(e) => setForm({ ...form, municipalityCode: e.target.value, municipality: geo.municipios.find((m) => m.code === e.target.value)?.name ?? '' })}>
                  <option value="">{!form.stateCode ? 'Elige primero un estado' : geo.municipiosStatus === 'loading' ? 'Cargando…' : 'Selecciona un municipio'}</option>
                  {geo.municipios.map((m) => <option key={m.code} value={m.code}>{m.name}</option>)}
                </select>
              )}
            </label>
            {(geo.estadosStatus === 'error' || geo.municipiosStatus === 'error') && API_MODE === 'api' && (
              <p className="inline-note field-full"><Icon name="i-info" />No se pudo cargar la lista de estados o municipios; escríbelos a mano. <button type="button" className="btn btn-outline btn-sm" onClick={geo.retry}>Reintentar</button></p>
            )}
            <label className="field"><span>Teléfono</span>
              <input className="text-input" value={form.phone} type="tel" placeholder="55 0000 0000" autoComplete="off" onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </label>
          </div>
          {error && <p className="login-message" role="alert">{error}</p>}
          <p className="inline-note"><Icon name="i-info" />El teléfono permite dar seguimiento al apartado. El RFC es necesario para facturar.</p>
          <footer className="modal-actions">
            <button className="btn btn-outline" onClick={() => setCreating(false)}>Volver</button>
            <button className="btn btn-primary" disabled={saving} onClick={save}>{saving ? 'Guardando…' : 'Guardar cliente'}</button>
          </footer>
        </div>
      )}
    </Modal>
  );
}
