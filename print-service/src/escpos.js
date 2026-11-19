/** Construcción de trabajos ESC/POS. CP858 = CP850 con € en 0xD5; cubre acentos, ñ y ¿¡. */
const HIGH = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈ€ÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´­±‗¾¶§÷¸°¨·¹³²■ ';
const MAP = new Map([...HIGH].map((ch, i) => [ch, 0x80 + i]));

const ESC = 0x1b, GS = 0x1d, LF = 0x0a;

/** Texto → bytes CP858; lo que no existe en la página de códigos sale como «?». */
export function encodeText(text) {
  const bytes = [];
  for (const ch of String(text).normalize('NFC')) {
    const cp = ch.codePointAt(0);
    if (cp >= 0x20 && cp < 0x7f) bytes.push(cp);
    else if (cp === 0x09) bytes.push(0x20);
    else bytes.push(MAP.get(ch) ?? 0x3f);
  }
  return bytes;
}

export const cmd = {
  init: () => [ESC, 0x40],
  codepage: (n) => [ESC, 0x74, n],
  /** Área imprimible: margen izquierdo (GS L) y ancho (GS W) en puntos; el papel es más ancho que el área útil. */
  area: (left, width) => [GS, 0x4c, left & 255, left >> 8, GS, 0x57, width & 255, width >> 8],
  feed: (n) => [ESC, 0x64, n],
  /** Corte parcial tras avanzar el papel. */
  cut: () => [GS, 0x56, 0x42, 0x00],
  /** Pulso de cajón: pin 0/1, 25×2 ms encendido, 250×2 ms apagado. */
  drawer: (pin = 0) => [ESC, 0x70, pin, 25, 250]
};

/**
 * Ticket completo: init, página de códigos, líneas, avance, corte y (opcional) cajón.
 * Cada línea se trunca a `columns` para no desbordar el papel.
 */
export function buildTicket(lines, { openDrawer = false, cut = true, codepage = 19, drawerPin = 0, columns = 40, tearFeed = 5, areaWidth = 0, leftMargin = 0 } = {}) {
  const out = [...cmd.init(), ...cmd.codepage(codepage)];
  if (areaWidth > 0) out.push(...cmd.area(leftMargin, areaWidth));
  for (const line of lines) out.push(...encodeText(String(line).slice(0, columns)), LF);
  out.push(...cmd.feed(cut ? 4 : tearFeed));
  if (cut) out.push(...cmd.cut());
  if (openDrawer) out.push(...cmd.drawer(drawerPin));
  return Buffer.from(out);
}

export function buildDrawer(pin = 0) {
  return Buffer.from([...cmd.init(), ...cmd.drawer(pin)]);
}
