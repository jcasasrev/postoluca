import { useEffect, useState } from 'react';
import { seedIfEmpty } from '../data/seed';
import { Login } from '../features/login/Login';
import { useCompany } from '../stores/company';
import { useConnection } from '../stores/connection';
import { useSession } from '../stores/session';
import { SpriteSheet } from '../ui/Icon';
import { Toasts } from '../ui/Toasts';
import { Shell } from './Shell';

export function App() {
  const user = useSession((s) => s.user);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void (async () => {
      await seedIfEmpty();
      await useCompany.getState().load();
      await useConnection.getState().refreshPending();
      setReady(true);
    })();
  }, []);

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
