import { useEffect, useState } from 'react';
import { API_MODE, posnbr } from '../../api';
import type { Bodega } from '../../api/bodegas';

const CACHE_KEY = 'pos.bodegas';
const read = (): Bodega[] => { try { return JSON.parse(localStorage.getItem(CACHE_KEY) ?? '[]') as Bodega[]; } catch { return []; } };

/**
 * Bodegas del sistema (`GET /bodegas/`) para elegir la surtidora de un pedido. Con red se refrescan y se guardan; sin red se usa la última lista.
 * En demostración (mock) no hay lista: devuelve [] y se usan los almacenes locales.
 */
export function useBodegas(): Bodega[] {
  const [list, setList] = useState<Bodega[]>(() => (API_MODE === 'api' ? read() : []));
  useEffect(() => {
    if (API_MODE !== 'api' || !navigator.onLine) return;
    let alive = true;
    posnbr.bodegas().then((b) => {
      if (!alive || !b.length) return;
      setList(b);
      try { localStorage.setItem(CACHE_KEY, JSON.stringify(b)); } catch { /* sin storage: solo en memoria */ }
    }).catch(() => { /* se queda con la última lista */ });
    return () => { alive = false; };
  }, []);
  return list;
}
