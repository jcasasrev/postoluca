import { useEffect, useState } from 'react';
import { API_MODE } from '../api';
import { setPrintBranchSource } from '../data/printer';
import { seedIfEmpty } from '../data/seed';
import { refreshModalityFolios, syncCatalogNow, syncEmpresaNow } from './sync';
import { Login } from '../features/login/Login';
import { useCompany } from '../stores/company';
import { useConnection } from '../stores/connection';
import { useSession } from '../stores/session';
import { SpriteSheet } from '../ui/Icon';
import { Toasts } from '../ui/Toasts';
import { Shell } from './Shell';

// Cada ticket se imprime en la impresora de la sucursal de la modalidad con la que se inició sesión.
setPrintBranchSource(() => useSession.getState().user?.modality?.kosu);

export function App() {
  const user = useSession((s) => s.user);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void (async () => {
      await seedIfEmpty({ products: API_MODE !== 'api', customers: API_MODE !== 'api', accounts: API_MODE !== 'api', demoCompanies: API_MODE !== 'api' });
      if (navigator.onLine) await syncEmpresaNow(); // razón social real antes de pintar
      await useCompany.getState().load();
      await refreshModalityFolios(); // sesión restaurada: retoma la serie de folios de su caja
      if (API_MODE === 'api' && navigator.onLine) void useSession.getState().refreshPermisos(); // permisos al día; sin red conserva los guardados
      await useConnection.getState().refreshPending();
      setReady(true);
      // Catálogo real al arrancar; si falla, se usa la caché local.
      if (navigator.onLine) void syncCatalogNow();
    })();
  }, []);

  // Y de nuevo al iniciar sesión (la sucursal activa depende del usuario).
  useEffect(() => {
    if (user && navigator.onLine) void syncCatalogNow();
  }, [user]);

  useEffect(() => {
    document.body.classList.remove('auth-pending', 'auth-in', 'auth-out');
    document.body.classList.add(user ? 'auth-in' : 'auth-out');
  }, [user]);

  if (!ready) return null;
  return (
    <>
      <SpriteSheet />
      {user ? <Shell /> : <Login />}
      <Toasts />
    </>
  );
}
