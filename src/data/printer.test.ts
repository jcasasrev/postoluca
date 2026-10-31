import { beforeEach, describe, expect, it } from 'vitest';
import { printer } from './printer';

beforeEach(() => printer.reset());

describe('printer', () => {
  it('imprime cuando el servicio local está disponible', async () => {
    expect(await printer.print(['a'])).toEqual({ ok: true, queued: false });
    expect(printer.lastTicket()).toEqual(['a']);
  });
  it('con la impresora apagada encola el trabajo en vez de perderlo', async () => {
    printer.setAvailable(false);
    expect(await printer.print(['a'])).toEqual({ ok: false, queued: true });
    expect(printer.queueLength()).toBe(1);
  });
  it('retry vacía la cola al volver la impresora', async () => {
    printer.setAvailable(false);
    await printer.print(['a']);
    await printer.print(['b']);
    printer.setAvailable(true);
    expect(await printer.retry()).toBe(2);
    expect(printer.queueLength()).toBe(0);
  });
});
