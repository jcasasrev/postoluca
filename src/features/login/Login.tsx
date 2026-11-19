import { useState, type FormEvent } from 'react';
import { API_MODE } from '../../api';
import { useCompany } from '../../stores/company';
import { DEMO_ACCOUNTS, useSession } from '../../stores/session';
import { Icon } from '../../ui/Icon';

export function Login() {
  const company = useCompany((s) => s.companies.find((c) => c.id === s.companyId));
  const login = useSession((s) => s.login);
  const pending = useSession((s) => s.pending);
  const selectModality = useSession((s) => s.selectModality);
  const cancelPending = useSession((s) => s.cancelPending);
  const [busy, setBusy] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState<{ text: string; info?: boolean } | null>(null);
  const [invalid, setInvalid] = useState<{ user?: boolean; pass?: boolean }>({});

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setInvalid({ user: !username.trim(), pass: !password });
      setMessage({ text: 'Escribe tu usuario y contraseña para continuar.' });
      return;
    }
    setBusy(true);
    try {
      const r = await login(username, password);
      if (!r.ok) {
        // Solo las credenciales incorrectas marcan los campos; un fallo del servidor o de red no es culpa de lo escrito.
        setInvalid(/incorrectos/.test(r.error) ? { user: true, pass: true } : {});
        setMessage({ text: r.error });
      }
    } finally {
      setBusy(false);
    }
  };

  const choose = async (code: string) => {
    setBusy(true);
    try { await selectModality(code); } finally { setBusy(false); }
  };

  const fillDemo = (u: string, p: string) => {
    setUsername(u);
    setPassword(p);
    setInvalid({});
    setMessage({ text: 'Credenciales cargadas. Presiona Entrar a caja.', info: true });
  };

  return (
    <div className="login" id="loginScreen">
      <section className="login-brand" aria-label="Rodada punto de venta">
        <header className="login-brand-head">
          <div className="brand login-brand-logo">
            <Icon name="i-chainring" className="brand-mark" />
            <div>
              <span className="brand-word">rodada</span>
              <span className="brand-sub">punto de venta</span>
            </div>
          </div>
          <span className="login-terminal"><span className="login-terminal-dot" /><span>{API_MODE === 'api' ? 'Punto de venta' : 'Caja 03 · Centro'}</span></span>
        </header>
        <div className="login-brand-body">
          <p className="login-kicker">Acceso a la operación</p>
          <h1 className="login-headline">Abre caja.<br /><em>Todo listo</em> para vender.</h1>
          <p className="login-lede">
            Ventas, apartados, crédito y cobranza en un solo lugar. Tu sesión conserva la caja y la cola de sincronización de este equipo.
          </p>
        </div>
        <p className="login-brand-foot">Grupo Rodada · Punto de venta multiempresa</p>
      </section>

      <section className="login-panel">
        <div className="login-topline">
          <span><span className="login-live-dot" />Terminal autorizada</span>
          <span>{company?.short ?? ''}</span>
        </div>
        <form className="login-card" onSubmit={(e) => void submit(e)} noValidate hidden={!!pending}>
          <p className="login-eyebrow">Iniciar sesión</p>
          <h2 className="login-title">Tu caja te espera</h2>
          <p className="login-sub">Ingresa con tu cuenta para operar tu sucursal y caja asignadas.</p>

          <label className="login-field">
            <span>Usuario</span>
            <span className={'login-input' + (invalid.user ? ' has-error' : '')}>
              <Icon name="i-user" />
              <input
                id="loginUser" name="username" type="text" autoComplete="username" autoCapitalize="none"
                spellCheck={false} placeholder="tu.usuario" value={username} aria-invalid={invalid.user}
                onChange={(e) => { setUsername(e.target.value); setMessage(null); setInvalid({}); }}
              />
            </span>
          </label>

          <div className="login-field">
            <label htmlFor="loginPassword">Contraseña</label>
            <span className={'login-input' + (invalid.pass ? ' has-error' : '')}>
              <Icon name="i-lock" />
              <input
                id="loginPassword" name="password" type={showPassword ? 'text' : 'password'}
                autoComplete="current-password" placeholder="Tu contraseña" value={password} aria-invalid={invalid.pass}
                onChange={(e) => { setPassword(e.target.value); setMessage(null); setInvalid({}); }}
              />
              <button
                className={'login-eye' + (showPassword ? ' is-active' : '')} type="button"
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'} aria-pressed={showPassword}
                onClick={() => setShowPassword((v) => !v)}
              >
                <Icon name="i-eye" />
              </button>
            </span>
          </div>

          <div className="login-meta">
            <span><Icon name="i-shield" />Sesión local en este equipo</span>
            <button className="login-help" type="button" onClick={() => setMessage({ text: 'Pide a la administración que restablezca tu acceso.', info: true })}>
              ¿Olvidaste tu contraseña?
            </button>
          </div>

          {message && (
            <p className={'login-message' + (message.info ? ' is-info' : '')} role="alert" aria-live="polite">{message.text}</p>
          )}

          <button className="btn btn-primary login-submit" type="submit" disabled={busy}>
            <span>{busy ? 'Validando…' : 'Entrar a caja'}</span>
            <Icon name="i-chevron-right" />
          </button>

          {API_MODE !== 'api' && (
          <div className="login-demo">
            <div className="login-demo-head"><span>Accesos de demostración</span><span>Elige una cuenta</span></div>
            <div className="login-demo-grid">
              {DEMO_ACCOUNTS.map((a) => (
                <button key={a.username} className="login-demo-option" type="button" onClick={() => fillDemo(a.username, a.password)}>
                  <span className="login-demo-avatar">{a.initials}</span>
                  <span className="login-demo-copy"><strong>{a.access} · {a.name}</strong><small>{a.username} / {a.password}</small></span>
                  <Icon name="i-chevron-right" />
                </button>
              ))}
            </div>
          </div>
          )}
        </form>
        {pending && (
          <div className="login-card" role="group" aria-label="Elegir modalidad">
            <p className="login-eyebrow">Hola, {pending.user.name}</p>
            <h2 className="login-title">Elige tu caja</h2>
            <p className="login-sub">Tu usuario tiene varias modalidades. La que elijas define la sucursal, bodega y caja de esta sesión.</p>
            <div className="login-demo-grid">
              {pending.modalities.map((m) => (
                <button key={m.code} className="login-demo-option" type="button" disabled={busy} onClick={() => void choose(m.code)}>
                  <span className="login-demo-avatar">{m.register}</span>
                  <span className="login-demo-copy"><strong>{m.code} · Caja {m.register}</strong><small>Sucursal {m.kosu} · Bodega {m.kobo}</small></span>
                  <Icon name="i-chevron-right" />
                </button>
              ))}
            </div>
            <button className="login-help" type="button" onClick={cancelPending}>Volver</button>
          </div>
        )}
        <footer className="login-foot"><span>© 2026 Rodada POS</span><span>v1.0</span></footer>
      </section>
    </div>
  );
}
