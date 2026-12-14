import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Modo `service`: el cliente habla HTTP con print-service; el fetch se simula. */
describe('printer (modo service)', () => {
  let calls: Array<{ url: string; body?: string; headers: Record<string, string> }>;
  let responder: (url: string) => Response | Promise<Response>;
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

  beforeEach(async () => {
    vi.resetModules();
    vi.stubEnv('VITE_PRINT_MODE', 'service');
    vi.stubEnv('VITE_PRINT_URL', 'http://localhost:4888');
    vi.stubEnv('VITE_PRINT_TOKEN', ''); // .env.local puede traer una clave real
    localStorage.clear();
    calls = [];
    responder = () => json(200, { ok: true });
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, body: init?.body as string | undefined, headers: (init?.headers ?? {}) as Record<string, string> });
      return responder(url);
    }));
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  const load = async () => {
    (await import('./device')).resetDeviceMemo();
    return (await import('./printer')).printer;
  };

  it('envía el ticket al servicio con la bandera de cajón', async () => {
    const p = await load();
    expect(await p.print(['a'], { openDrawer: true })).toEqual({ ok: true, queued: false });
    expect(calls[0].url).toBe('http://localhost:4888/print/ticket');
    expect(JSON.parse(calls[0].body!)).toEqual({ lines: ['a'], openDrawer: true });
  });

  it('si el servicio no responde, encola, persiste y reintenta al volver', async () => {
    const p = await load();
    responder = () => { throw new Error('ECONNREFUSED'); };
    const r = await p.print(['a']);
    expect(r).toMatchObject({ ok: false, queued: true });
    expect(p.queueLength()).toBe(1);
    expect(JSON.parse(localStorage.getItem('pos.print.queue')!)).toHaveLength(1);
    expect(await p.retry()).toBe(0);
    expect(p.queueLength()).toBe(1);
    responder = () => json(200, { ok: true });
    expect(await p.retry()).toBe(1);
    expect(p.queueLength()).toBe(0);
  });

  it('un error 5xx de la impresora también queda en cola; un 4xx no', async () => {
    const p = await load();
    responder = () => json(502, { ok: false, error: 'No se pudo abrir la impresora' });
    expect(await p.print(['a'])).toMatchObject({ ok: false, queued: true });
    responder = () => json(400, { ok: false, error: 'lines inválido' });
    expect(await p.print(['b'])).toMatchObject({ ok: false, queued: false, error: 'lines inválido' });
    expect(p.queueLength()).toBe(1);
  });

  it('la cola sobrevive a recargar la página', async () => {
    let p = await load();
    responder = () => { throw new Error('down'); };
    await p.print(['a']);
    vi.resetModules();
    p = await load();
    expect(p.queueLength()).toBe(1);
  });

  it('status refleja el estado real del servicio', async () => {
    const p = await load();
    responder = () => json(200, { ok: true, ready: true, printer: 'POS80', state: 'idle' });
    expect(await p.status()).toMatchObject({ state: 'ready', printer: 'POS80' });
    responder = () => json(200, { ok: true, ready: false, printer: 'POS80', state: 'offline' });
    expect((await p.status()).state).toBe('offline');
    responder = () => { throw new Error('down'); };
    expect((await p.status()).state).toBe('unavailable');
  });

  it('con URL relativa imprime por el proxy del mismo sitio y manda equipo y clave', async () => {
    vi.stubEnv('VITE_PRINT_URL', '/print-service');
    vi.stubEnv('VITE_PRINT_TOKEN', 'abc');
    localStorage.setItem('pos.device.name', 'Tablet Piso');
    const p = await load();
    expect(await p.print(['a'])).toEqual({ ok: true, queued: false });
    expect(calls[0].url).toBe('/print-service/print/ticket');
    expect(calls[0].headers).toMatchObject({ 'X-Terminal': 'Tablet Piso', 'X-Print-Token': 'abc' });
  });

  it('sin clave configurada no manda X-Print-Token; el equipo recibe un nombre por defecto', async () => {
    const p = await load();
    await p.print(['a']);
    expect(calls[0].headers['X-Print-Token']).toBeUndefined();
    expect(calls[0].headers['X-Terminal']).toMatch(/^Equipo-[0-9A-F]{4}$/);
    expect(localStorage.getItem('pos.device.name')).toBe(calls[0].headers['X-Terminal']);
  });

  describe('por sucursal', () => {
    beforeEach(() => {
      vi.stubEnv('VITE_PRINT_URL', '/print-service');
      vi.stubEnv('VITE_PRINT_POR_SUCURSAL', 'true');
    });
    const loadWith = async (kosu: string | undefined) => {
      const mod = await import('./printer');
      (await import('./device')).resetDeviceMemo();
      mod.setPrintBranchSource(() => kosu);
      return mod.printer;
    };

    it('manda el ticket a la impresora de la sucursal de la sesión, sin la ruta en el cuerpo', async () => {
      const p = await loadWith('005');
      await p.print(['a']);
      expect(calls[0].url).toBe('/print-service/005/print/ticket');
      expect(JSON.parse(calls[0].body!)).toEqual({ lines: ['a'], openDrawer: false });
      await p.status();
      expect(calls[1].url).toBe('/print-service/005/health');
    });

    it('la impresora fija del equipo manda sobre la sucursal', async () => {
      localStorage.setItem('pos.device.printer', '005-2');
      const p = await loadWith('101');
      await p.print(['a']);
      expect(calls[0].url).toBe('/print-service/005-2/print/ticket');
      expect(p.route()).toBe('005-2');
    });

    it('un ticket atorado sale en la sucursal donde se hizo aunque cambie la sesión', async () => {
      let kosu = '005';
      const mod = await import('./printer');
      (await import('./device')).resetDeviceMemo();
      mod.setPrintBranchSource(() => kosu);
      responder = () => { throw new Error('down'); };
      await mod.printer.print(['a']);
      kosu = '101';
      responder = () => json(200, { ok: true });
      expect(await mod.printer.retry()).toBe(1);
      expect(calls.at(-1)!.url).toBe('/print-service/005/print/ticket');
    });

    it('sin sesión ni impresora fija usa la ruta general', async () => {
      const p = await loadWith(undefined);
      await p.print(['a']);
      expect(calls[0].url).toBe('/print-service/print/ticket');
    });
  });

  it('sin VITE_PRINT_POR_SUCURSAL la sucursal no cambia la ruta', async () => {
    const mod = await import('./printer');
    (await import('./device')).resetDeviceMemo();
    mod.setPrintBranchSource(() => '005');
    await mod.printer.print(['a']);
    expect(calls[0].url).toBe('http://localhost:4888/print/ticket');
  });

  it('una terminal imprime pero nunca abre el cajón de la caja', async () => {
    localStorage.setItem('pos.device.role', 'terminal');
    const p = await load();
    await p.print(['a'], { openDrawer: true });
    expect(JSON.parse(calls[0].body!)).toEqual({ lines: ['a'], openDrawer: false });
    expect(await p.openDrawer()).toMatchObject({ ok: false, error: expect.stringMatching(/terminal/) });
    expect(calls).toHaveLength(1);
  });
});
