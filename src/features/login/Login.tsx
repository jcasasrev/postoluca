import { useEffect, useRef, useState, type FormEvent } from 'react';
import { API_MODE } from '../../api';
import { useCompany } from '../../stores/company';
import { DEMO_ACCOUNTS, useSession } from '../../stores/session';
import { Icon } from '../../ui/Icon';

const IS_API = API_MODE === 'api';

type Invalid = { user?: boolean; pass?: boolean; modality?: boolean; turno?: boolean };

export function Login() {
  const company = useCompany((s) => s.companies.find((c) => c.id === s.companyId));
  const login = useSession((s) => s.login);
  const pending = useSession((s) => s.pending);
  const cancelPending = useSession((s) => s.cancelPending);
  const enterWith = useSession((s) => s.enterWith);
  const turnos = useSession((s) => s.turnos);
  const turnosError = useSession((s) => s.turnosError);
  const loadTurnos = useSession((s) => s.loadTurnos);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [modalityCode, setModalityCode] = useState('');
  const [turnoId, setTurnoId] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState<{ text: string; info?: boolean } | null>(null);
  const [invalid, setInvalid] = useState<Invalid>({});
  const verifying = useRef<Promise<boolean> | null>(null);

  // Los turnos no dependen del usuario: se cargan al abrir la pantalla.
  useEffect(() => { if (IS_API) void loadTurnos(); }, [loadTurnos]);
  // Credenciales validadas: queda elegida la modalidad configurada del usuario (la primera); al editar usuario/contraseña se vacía.
  useEffect(() => { setModalityCode(pending?.modalities[0]?.code ?? ''); }, [pending]);
  // Al salir de la pantalla se olvidan las credenciales validadas.
  useEffect(() => () => cancelPending(), [cancelPending]);

  const editCredentials = (apply: () => void) => {
    apply();
    setMessage(null);
    setInvalid({});
    if (useSession.getState().pending) cancelPending();
  };

  /** Valida usuario y contraseña (api) y carga sus modalidades; true si quedaron validadas. */
  const verify = (): Promise<boolean> => {
    if (!IS_API || !username.trim() || !password) return Promise.resolve(false);
    if (useSession.getState().pending) return Promise.resolve(true);
    if (verifying.current) return verifying.current;
    setChecking(true);
    const run = (async () => {
      const r = await login(username, password);
      if (!r.ok) {
        // Solo las credenciales incorrectas marcan los campos; un fallo del servidor o de red no es culpa de lo escrito.
        setInvalid(/incorrectos/.test(r.error) ? { user: true, pass: true } : {});
        setMessage({ text: r.error });
      }
      return r.ok;
    })().finally(() => { verifying.current = null; setChecking(false); });
    verifying.current = run;
    return run;
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setInvalid({ user: !username.trim(), pass: !password });
      setMessage({ text: 'Escribe tu usuario y contraseña para continuar.' });
      return;
    }
    setBusy(true);
    try {
      if (!IS_API) {
        const r = await login(username, password);
        if (!r.ok) { setInvalid({ user: true, pass: true }); setMessage({ text: r.error }); }
        return;
      }
      if (!(await verify())) return;
      if (!turnos.length) await loadTurnos();
      const modality = modalityCode || useSession.getState().pending?.modalities[0]?.code || '';
      if (!modality || !turnoId) {
        setInvalid({ modality: !modality, turno: !turnoId });
        setMessage({ text: !modality ? 'Elige tu modalidad para continuar.' : useSession.getState().turnosError ?? 'Elige tu turno para continuar.' });
        return;
      }
      try {
        if (!(await enterWith(modality, turnoId))) setMessage({ text: 'La modalidad o el turno ya no están disponibles. Vuelve a elegirlos.' });
      } catch (err) {
        // Otra modalidad de la lista que no se pudo usar (sin caja configurada, no existe, sin conexión).
        setInvalid({ modality: true });
        setMessage({ text: err instanceof Error && err.message ? err.message : `No se pudo usar la modalidad ${modality}.` });
      }
    } finally {
      setBusy(false);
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
      <section className="login-brand" aria-label="GRUPO NAHEL punto de venta">
        <header className="login-brand-head">
          <div className="brand login-brand-logo">
            <Icon name="i-nahel" className="brand-mark" />
            <div>
              <span className="brand-word">GRUPO NAHEL</span>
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
        <p className="login-brand-foot">GRUPO NAHEL · Punto de venta multiempresa</p>
      </section>

      <section className="login-panel">
        <div className="login-topline">
          <span><span className="login-live-dot" />Terminal autorizada</span>
          <span>{company?.short ?? ''}</span>
        </div>
        <form className="login-card" onSubmit={(e) => void submit(e)} noValidate>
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
                onChange={(e) => { const v = e.target.value; editCredentials(() => setUsername(v)); }}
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
                onChange={(e) => { const v = e.target.value; editCredentials(() => setPassword(v)); }}
                onBlur={() => { if (username.trim() && password) void verify(); }}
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

          {IS_API && (
            <>
              <label className="login-field">
                <span>Modalidad</span>
                <span className={'login-input' + (invalid.modality ? ' has-error' : '')}>
                  <Icon name="i-store" />
                  <select
                    id="loginModality" name="modality" value={modalityCode} disabled={!pending} aria-invalid={invalid.modality}
                    onChange={(e) => { setModalityCode(e.target.value); setInvalid((v) => ({ ...v, modality: false })); setMessage(null); }}
                  >
                    {!pending && <option value="">{checking ? 'Validando usuario…' : 'Escribe usuario y contraseña'}</option>}
                    {pending && !pending.modalities.length && <option value="">Elige tu modalidad</option>}
                    {pending && (pending.others.length ? (
                      <>
                        <optgroup label="Tu modalidad">
                          {pending.modalities.map((m) => <option key={m.code} value={m.code}>{m.code} · Caja {m.register} · Suc. {m.kosu}</option>)}
                        </optgroup>
                        <optgroup label="Otras modalidades">
                          {pending.others.map((o) => (
                            <option key={o.code} value={o.code}>
                              {[o.code, o.register && `Caja ${o.register}`, o.kosu && `Suc. ${o.kosu}`, o.name].filter(Boolean).join(' · ')}
                            </option>
                          ))}
                        </optgroup>
                      </>
                    ) : pending.modalities.map((m) => <option key={m.code} value={m.code}>{m.code} · Caja {m.register} · Suc. {m.kosu}</option>))}
                  </select>
                  <Icon name="i-chevron-down" />
                </span>
              </label>

              <label className="login-field">
                <span>Turno</span>
                <span className={'login-input' + (invalid.turno ? ' has-error' : '')}>
                  <Icon name="i-clock" />
                  <select
                    id="loginTurno" name="turno" value={turnoId} disabled={!turnos.length} aria-invalid={invalid.turno}
                    onChange={(e) => { setTurnoId(e.target.value); setInvalid((v) => ({ ...v, turno: false })); setMessage(null); }}
                  >
                    <option value="">{turnos.length ? 'Elige tu turno' : turnosError ? 'No se pudieron cargar los turnos' : 'Cargando turnos…'}</option>
                    {turnos.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                  <Icon name="i-chevron-down" />
                </span>
              </label>
            </>
          )}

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
            <span>{busy ? 'Entrando…' : 'Entrar a caja'}</span>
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
        <footer className="login-foot"><span>© 2026 GRUPO NAHEL POS</span><span>v1.0</span></footer>
      </section>
    </div>
  );
}
