import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTicket, buildDrawer, encodeText } from '../src/escpos.js';

test('codifica acentos y ñ en CP858', () => {
  assert.deepEqual(encodeText('áéíóúñÑ¿¡'), [0xa0, 0x82, 0xa1, 0xa2, 0xa3, 0xa4, 0xa5, 0xa8, 0xad]);
  assert.deepEqual(encodeText('€'), [0xd5]);
  assert.deepEqual(encodeText('日'), [0x3f]);
});

test('ticket: init, página de códigos, líneas, corte y sin cajón por defecto', () => {
  const b = [...buildTicket(['Hola'], { codepage: 19 })];
  assert.deepEqual(b.slice(0, 5), [0x1b, 0x40, 0x1b, 0x74, 19]);
  assert.deepEqual(b.slice(5, 10), [0x48, 0x6f, 0x6c, 0x61, 0x0a]);
  assert.deepEqual(b.slice(-4), [0x1d, 0x56, 0x42, 0x00]);
});

test('ticket con cajón agrega el pulso ESC p', () => {
  const b = [...buildTicket(['x'], { openDrawer: true, drawerPin: 0 })];
  assert.deepEqual(b.slice(-5), [0x1b, 0x70, 0, 25, 250]);
});

test('las líneas se truncan al ancho del papel', () => {
  const b = buildTicket(['a'.repeat(80)], { columns: 48 });
  assert.equal([...b].filter((x) => x === 0x61).length, 48);
});

test('apertura de cajón sola', () => {
  assert.deepEqual([...buildDrawer(1)], [0x1b, 0x40, 0x1b, 0x70, 1, 25, 250]);
});

test('sin cortador avanza papel para rasgar y no envía GS V', () => {
  const b = [...buildTicket(['x'], { cut: false, tearFeed: 6 })];
  assert.deepEqual(b.slice(-3), [0x1b, 0x64, 6]);
  assert.ok(!b.includes(0x1d));
});
