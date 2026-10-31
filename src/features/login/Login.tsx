import { useState, type FormEvent } from 'react';
import { DEMO_ACCOUNTS, useSession } from '../../stores/session';
import { Icon } from '../../ui/Icon';

export function Login() {
  const login = useSession((s) => s.login);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState<{ text: string; info?: boolean } | null>(null);
  const [invalid, setInvalid] = useState<{ user?: boolean; pass?: boolean }>({});

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setInvalid({ user: !username.trim(), pass: !password });
      setMessage({ text: 'Escribe tu usuario y contraseña para continuar.' });
      return;
    }
    const r = login(username, password);
    if (!r.ok) {
      setInvalid({ user: true, pass: true });
      setMessage({ text: r.error ?? 'Error de acceso.' });
    }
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
          <span className="login-terminal"><span className="login-terminal-dot" /><span>Caja 03 · Centro</span></span>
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
          <span>Bicicletas del Centro</span>
        </div>
        <form className="login-card" onSubmit={submit} noValidate>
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

          <button className="btn btn-primary login-submit" type="submit">
            <span>Entrar a caja</span>
            <Icon name="i-chevron-right" />
          </button>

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
        </form>
        <footer className="login-foot"><span>© 2026 Rodada POS</span><span>v1.0</span></footer>
      </section>
    </div>
  );
}
