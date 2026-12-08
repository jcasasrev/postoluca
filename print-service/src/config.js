import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Lee `.env` (KEY=VALUE) sin dependencias; las variables de entorno reales tienen prioridad. */
function loadEnvFile() {
  const file = join(root, '.env');
  if (!existsSync(file)) return {};
  const out = {};
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (line.trim().startsWith('#')) continue;
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

export function loadConfig(env = { ...loadEnvFile(), ...process.env }) {
  const printerName = env.PRINTER_NAME || 'POS80';
  if (!/^[\w .\-()]{1,80}$/.test(printerName)) throw new Error('PRINTER_NAME contiene caracteres no permitidos.');
  return {
    printerName,
    port: Number(env.PORT) || 4888,
    // 127.0.0.1 = solo esta PC (el POS llega por el proxy /print-service). 0.0.0.0 = otros equipos de la LAN llaman directo.
    host: (env.HOST || '127.0.0.1').trim(),
    // Clave compartida opcional: si existe, los POST exigen el encabezado X-Print-Token
    token: (env.PRINT_TOKEN || '').trim(),
    allowedOrigins: (env.ALLOWED_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173').split(',').map((s) => s.trim()).filter(Boolean),
    codepage: Number(env.CODEPAGE_N ?? 19),
    drawerEnabled: String(env.DRAWER_ENABLED ?? 'true') !== 'false',
    drawerPin: Number(env.DRAWER_PIN) === 1 ? 1 : 0,
    columns: Math.min(80, Math.max(20, Number(env.COLUMNS) || 40)),
    // Opcional: ancho del área imprimible en puntos para térmicas con GS W (0 = no enviar; la TM-U220 de impacto no lo soporta)
    areaWidth: Math.min(832, Math.max(0, Number(env.PRINT_WIDTH_DOTS ?? 0) || 0)),
    leftMargin: Math.min(200, Math.max(0, Number(env.LEFT_MARGIN_DOTS) || 0)),
    cutEnabled: String(env.CUT_ENABLED ?? 'true') !== 'false',
    // Líneas en blanco al final cuando no hay cortador, para poder rasgar el ticket
    tearFeed: Math.min(15, Math.max(1, Number(env.TEAR_FEED) || 5))
  };
}
