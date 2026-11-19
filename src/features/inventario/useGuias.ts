import { useCallback, useEffect, useRef, useState } from 'react';
import { API_MODE, posnbr } from '../../api';
import type { GuiaLinea, GuiaTraslado } from '../../api/guias';

interface Cached<T> { at: string; data: T }
const read = <T,>(key: string): Cached<T> | null => { try { return JSON.parse(localStorage.getItem(key) ?? 'null') as Cached<T> | null; } catch { return null; } };
const write = <T,>(key: string, data: T) => { try { localStorage.setItem(key, JSON.stringify({ at: new Date().toISOString(), data } satisfies Cached<T>)); } catch { /* sin storage: solo en memoria */ } };
const listKey = (kosu: string) => `pos.guias.${kosu}`;
const detailKey = (id: number) => `pos.guia.${id}`;

export interface GuiasState {
  guias: GuiaTraslado[];
  loading: boolean;
  /** Mensaje si la última consulta falló (se siguen mostrando las guías guardadas, si hay). */
  error: string;
  /** Fecha de la última consulta exitosa. */
  updatedAt: string | null;
  reload(): void;
}

/**
 * Guías de traslado que van hacia la sucursal `kosu` (`GET /guias-traslado/:suendo`). Con red se refrescan y se guardan; sin red se usa la última lista.
 * En demostración (mock) no hay guías remotas: devuelve [].
 */
export function useGuias(kosu: string | undefined): GuiasState {
  const enabled = API_MODE === 'api' && !!kosu;
  const [guias, setGuias] = useState<GuiaTraslado[]>(() => (enabled ? read<GuiaTraslado[]>(listKey(kosu!))?.data ?? [] : []));
  const [updatedAt, setUpdatedAt] = useState<string | null>(() => (enabled ? read<GuiaTraslado[]>(listKey(kosu!))?.at ?? null : null));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    setLoading(true);
    posnbr.guiasTraslado(kosu!).then((g) => {
      if (!alive) return;
      setGuias(g); setError(''); write(listKey(kosu!), g); setUpdatedAt(new Date().toISOString());
    }).catch((e: unknown) => {
      if (alive) setError(e instanceof Error ? e.message : 'No se pudieron consultar las guías.');
    }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [enabled, kosu, tick]);

  return { guias, loading, error, updatedAt, reload };
}

export interface GuiaDetalleState { lineas: GuiaLinea[]; loading: boolean; error: string; reload(): void }

/** Artículos y cantidades de la guía elegida (`GET /detalle-guia/:idmaeedo`); las ya vistas se abren sin red. */
export function useGuiaDetalle(idmaeedo: number | null): GuiaDetalleState {
  const [lineas, setLineas] = useState<GuiaLinea[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  const seen = useRef<Map<number, GuiaLinea[]>>(new Map());

  useEffect(() => {
    setError('');
    if (idmaeedo == null) { setLineas([]); return; }
    const mem = seen.current.get(idmaeedo) ?? read<GuiaLinea[]>(detailKey(idmaeedo))?.data;
    setLineas(mem ?? []);
    if (API_MODE !== 'api') return;
    let alive = true;
    setLoading(true);
    posnbr.detalleGuia(idmaeedo).then((l) => {
      if (!alive) return;
      seen.current.set(idmaeedo, l); write(detailKey(idmaeedo), l); setLineas(l);
    }).catch((e: unknown) => {
      if (alive) setError(e instanceof Error ? e.message : 'No se pudo consultar el detalle de la guía.');
    }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [idmaeedo, tick]);

  return { lineas, loading, error, reload };
}
