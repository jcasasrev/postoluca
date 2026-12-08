import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createApp } from '../src/server.js';
import { loadConfig } from '../src/config.js';

async function start(io) {
  const cfg = loadConfig({ PRINTER_NAME: 'POS80', ALLOWED_ORIGINS: 'http://localhost:5173' });
  const server = createServer(createApp(cfg, io));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}
const okIo = (jobs) => ({
  sendRaw: async (n, b) => { jobs.push([n, b]); },
  printerStatus: async () => ({ found: true, ready: true, state: 'idle' }),
  listPrinters: async () => []
});
const post = (base, path, body, origin = 'http://localhost:5173') =>
  fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify(body) });

test('imprime un ticket y abre el cajón solo si se pide', async () => {
  const jobs = []; const s = await start(okIo(jobs));
  assert.equal((await post(s.base, '/print/ticket', { lines: ['a'], openDrawer: true })).status, 200);
  assert.equal(jobs.length, 1);
  assert.deepEqual([...jobs[0][1]].slice(-5), [0x1b, 0x70, 0, 25, 250]);
  s.close();
});

test('rechaza origen no autorizado y payload inválido', async () => {
  const s = await start(okIo([]));
  assert.equal((await post(s.base, '/print/ticket', { lines: ['a'] }, 'http://evil.example')).status, 403);
  assert.equal((await post(s.base, '/print/ticket', { lines: 'x' })).status, 400);
  s.close();
});

test('si la impresora falla responde 502 con el motivo', async () => {
  const s = await start({ ...okIo([]), sendRaw: async () => { throw new Error('No se pudo abrir la impresora'); } });
  const r = await post(s.base, '/print/ticket', { lines: ['a'] });
  assert.equal(r.status, 502);
  assert.match((await r.json()).error, /impresora/);
  s.close();
});

test('health reporta el estado', async () => {
  const s = await start(okIo([]));
  const j = await (await fetch(s.base + '/health', { headers: { Origin: 'http://localhost:5173' } })).json();
  assert.equal(j.ready, true); assert.equal(j.printer, 'POS80');
  s.close();
});

test('con PRINT_TOKEN exige la clave en los POST; health no la pide', async () => {
  const cfg = loadConfig({ PRINTER_NAME: 'POS80', ALLOWED_ORIGINS: 'http://localhost:5173', PRINT_TOKEN: 'abc' });
  const jobs = [];
  const server = createServer(createApp(cfg, okIo(jobs)));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const send = (headers) => fetch(base + '/print/ticket', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ lines: ['a'] }) });
  assert.equal((await send({})).status, 401);
  assert.equal((await send({ 'X-Print-Token': 'otra' })).status, 401);
  assert.equal((await send({ 'X-Print-Token': 'abc', 'X-Terminal': 'Tablet 1' })).status, 200);
  assert.equal(jobs.length, 1);
  assert.equal((await fetch(base + '/health')).status, 200);
  server.close();
});

test('sin origen (llamada por el proxy) imprime; HOST por defecto es loopback', async () => {
  const jobs = []; const s = await start(okIo(jobs));
  const r = await fetch(s.base + '/print/ticket', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lines: ['a'] }) });
  assert.equal(r.status, 200);
  assert.equal(loadConfig({}).host, '127.0.0.1');
  assert.equal(loadConfig({ HOST: '0.0.0.0' }).host, '0.0.0.0');
  s.close();
});
