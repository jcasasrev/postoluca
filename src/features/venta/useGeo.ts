import { useCallback, useEffect, useRef, useState } from 'react';
import { API_MODE, posnbr } from '../../api';
import type { GeoOption } from '../../api/posnbr';

export interface GeoLoader { estados(): Promise<GeoOption[]>; municipios(koci: string): Promise<GeoOption[]> }
type Status = 'idle' | 'loading' | 'ok' | 'error';

// Cachés de módulo: las listas casi no cambian, no se repiten peticiones al abrir el alta varias veces.
let estadosCache: GeoOption[] | null = null;
const municipiosCache = new Map<string, GeoOption[]>();
export const clearGeoCache = () => { estadosCache = null; municipiosCache.clear(); };

/**
 * Listas encadenadas Estado → Municipio. `enabled` (alta abierta) dispara la carga de estados; `stateCode` carga los municipios de ese estado.
 * Si una lista no carga (sin red o modo mock) el estado queda en 'error' y la UI cae a texto libre para no bloquear el alta.
 */
export function useGeo(enabled: boolean, stateCode: string, loader: GeoLoader = posnbr) {
  const live = loader !== posnbr || API_MODE === 'api';
  const [estados, setEstados] = useState<GeoOption[]>(estadosCache ?? []);
  const [estadosStatus, setEstadosStatus] = useState<Status>(estadosCache ? 'ok' : 'idle');
  const [municipios, setMunicipios] = useState<GeoOption[]>([]);
  const [municipiosStatus, setMunicipiosStatus] = useState<Status>('idle');
  const [tick, setTick] = useState(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    if (!enabled) return;
    if (!live) { setEstadosStatus('error'); return; }
    if (estadosCache) { setEstados(estadosCache); setEstadosStatus('ok'); return; }
    let cancelled = false;
    setEstadosStatus('loading');
    loaderRef.current.estados().then((l) => {
      if (cancelled) return;
      if (!l.length) { setEstadosStatus('error'); return; }
      estadosCache = l; setEstados(l); setEstadosStatus('ok');
    }, () => { if (!cancelled) setEstadosStatus('error'); });
    return () => { cancelled = true; };
  }, [enabled, live, tick]);

  useEffect(() => {
    setMunicipios([]);
    if (!enabled || !stateCode || !live) { setMunicipiosStatus('idle'); return; }
    const hit = municipiosCache.get(stateCode);
    if (hit) { setMunicipios(hit); setMunicipiosStatus('ok'); return; }
    let cancelled = false; // ignora respuestas de un estado que ya no está elegido
    setMunicipiosStatus('loading');
    loaderRef.current.municipios(stateCode).then((l) => {
      if (cancelled) return;
      if (!l.length) { setMunicipiosStatus('error'); return; }
      municipiosCache.set(stateCode, l); setMunicipios(l); setMunicipiosStatus('ok');
    }, () => { if (!cancelled) setMunicipiosStatus('error'); });
    return () => { cancelled = true; };
  }, [enabled, live, stateCode, tick]);

  const retry = useCallback(() => setTick((t) => t + 1), []);
  return { estados, estadosStatus, municipios, municipiosStatus, retry };
}
