import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearGeoCache, useGeo } from './useGeo';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const estados = [{ code: '001', name: 'Aguascalientes' }, { code: '010', name: 'Durango' }];
const muni: Record<string, { code: string; name: string }[]> = { '010': [{ code: '001', name: 'Canatlan' }], '001': [{ code: '001', name: 'Aguascalientes' }] };
const loader = () => ({ estados: vi.fn(async () => estados), municipios: vi.fn(async (k: string) => muni[k] ?? []) });

type Geo = ReturnType<typeof useGeo>;
let root: Root;
let last: Geo;
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

/** Monta el hook y devuelve `set` para cambiar sus argumentos (estado elegido / alta abierta). */
function mount(l: ReturnType<typeof loader>, enabled = true, stateCode = '') {
  const Probe = ({ enabled: e, s }: { enabled: boolean; s: string }) => { last = useGeo(e, s, l); return null; };
  const render = (e: boolean, s: string) => act(async () => { root.render(createElement(Probe, { enabled: e, s })); });
  return { render, start: () => render(enabled, stateCode) };
}

beforeEach(() => { clearGeoCache(); root = createRoot(document.createElement('div')); });
afterEach(() => act(() => root.unmount()));

describe('useGeo', () => {
  it('carga estados y, al elegir uno, sus municipios (y cachea)', async () => {
    const l = loader();
    const m = mount(l);
    await m.start(); await flush();
    expect(last.estadosStatus).toBe('ok');
    expect(last.municipiosStatus).toBe('idle');
    await m.render(true, '010'); await flush();
    expect(last.municipios).toEqual(muni['010']);
    await m.render(true, '001'); await flush();
    expect(last.municipios).toEqual(muni['001']);
    await m.render(true, '010'); await flush(); // desde caché
    expect(last.municipios).toEqual(muni['010']);
    expect(l.municipios).toHaveBeenCalledTimes(2);
    expect(l.estados).toHaveBeenCalledTimes(1);
  });

  it('si no cargan los estados queda en error (la UI cae a texto libre) y reintentar recarga', async () => {
    const l = loader();
    l.estados.mockRejectedValueOnce(new Error('sin red'));
    const m = mount(l);
    await m.start(); await flush();
    expect(last.estadosStatus).toBe('error');
    await act(async () => { last.retry(); }); await flush();
    expect(last.estadosStatus).toBe('ok');
  });

  it('no consulta nada mientras el alta no está abierta', async () => {
    const l = loader();
    const m = mount(l, false, '010');
    await m.start(); await flush();
    expect(l.estados).not.toHaveBeenCalled();
    expect(l.municipios).not.toHaveBeenCalled();
  });
});
