import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { loadConfig } from './config.js';
import { buildDrawer, buildTicket } from './escpos.js';
import { listPrinters, printerStatus, sendRaw } from './rawPrinter.js';

const MAX_BODY = 64 * 1024, MAX_LINES = 500, MAX_LINE = 200;

export function createApp(cfg, io = { sendRaw, printerStatus, listPrinters }) {
  let chain = Promise.resolve(); // un trabajo a la vez: los tickets no se intercalan
  const enqueue = (fn) => { const r = chain.then(fn); chain = r.catch(() => {}); return r; };
  const log = (level, msg, extra = {}) => console.log(JSON.stringify({ t: new Date().toISOString(), level, msg, ...extra }));

  const send = (res, status, body, origin) => {
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      ...(origin ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {})
    });
    res.end(JSON.stringify(body));
  };

  const readJson = (req) => new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(Object.assign(new Error('Cuerpo demasiado grande.'), { status: 413 })); req.destroy(); } else chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); }
      catch { reject(Object.assign(new Error('JSON inválido.'), { status: 400 })); }
    });
    req.on('error', reject);
  });

  const validLines = (l) => Array.isArray(l) && l.length > 0 && l.length <= MAX_LINES && l.every((x) => typeof x === 'string' && x.length <= MAX_LINE);

  return async (req, res) => {
    const origin = req.headers.origin;
    const allowed = origin && cfg.allowedOrigins.includes(origin) ? origin : null;
    if (origin && !allowed) return send(res, 403, { ok: false, error: 'Origen no autorizado.' });

    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        ...(allowed ? { 'Access-Control-Allow-Origin': allowed, Vary: 'Origin' } : {}),
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, X-Terminal, X-Print-Token',
        'Access-Control-Allow-Private-Network': 'true', 'Access-Control-Max-Age': '600'
      });
      return res.end();
    }

    const url = new URL(req.url ?? '/', 'http://localhost');
    // Equipo que envía el trabajo (tablet, celular, PC): solo para la bitácora, recortado y sin caracteres de control
    const terminal = String(req.headers['x-terminal'] ?? '').replace(/[^\w .-]/g, '').slice(0, 40) || 'desconocido';
    if (req.method === 'POST' && cfg.token && req.headers['x-print-token'] !== cfg.token) {
      log('warn', 'clave de impresión inválida', { terminal, path: url.pathname });
      return send(res, 401, { ok: false, error: 'Clave de impresión inválida.' }, allowed);
    }
    try {
      if (req.method === 'GET' && url.pathname === '/health') {
        const st = await io.printerStatus(cfg.printerName).catch((e) => ({ found: false, ready: false, state: 'unknown', detail: e.message }));
        return send(res, 200, { ok: true, service: 'pos-print-service', printer: cfg.printerName, drawer: cfg.drawerEnabled, columns: cfg.columns, cut: cfg.cutEnabled, ...st }, allowed);
      }
      if (req.method === 'GET' && url.pathname === '/printers') return send(res, 200, { ok: true, printers: await io.listPrinters() }, allowed);

      if (req.method === 'POST' && url.pathname === '/print/ticket') {
        const body = await readJson(req);
        if (!validLines(body.lines)) return send(res, 400, { ok: false, error: 'lines debe ser un arreglo de 1 a 500 textos (máx. 200 caracteres).' }, allowed);
        const bytes = buildTicket(body.lines, { openDrawer: cfg.drawerEnabled && body.openDrawer === true, codepage: cfg.codepage, drawerPin: cfg.drawerPin, columns: cfg.columns, cut: cfg.cutEnabled, tearFeed: cfg.tearFeed, areaWidth: cfg.areaWidth, leftMargin: cfg.leftMargin });
        await enqueue(() => io.sendRaw(cfg.printerName, bytes));
        log('info', 'ticket impreso', { terminal, lines: body.lines.length, drawer: body.openDrawer === true });
        return send(res, 200, { ok: true }, allowed);
      }
      if (req.method === 'POST' && url.pathname === '/drawer/open') {
        if (!cfg.drawerEnabled) return send(res, 409, { ok: false, error: 'El cajón está deshabilitado en la configuración.' }, allowed);
        await enqueue(() => io.sendRaw(cfg.printerName, buildDrawer(cfg.drawerPin)));
        log('info', 'cajón abierto', { terminal });
        return send(res, 200, { ok: true }, allowed);
      }
      if (req.method === 'POST' && url.pathname === '/print/test') {
        const lines = ['PRUEBA DE IMPRESION', 'POS - servicio local', `Impresora: ${cfg.printerName}`, '-'.repeat(cfg.columns),
          'Acentos: áéíóú ÁÉÍÓÚ ñ Ñ ¿? ¡! €', '0123456789'.repeat(Math.ceil(cfg.columns / 10)).slice(0, cfg.columns), 'Fin de la prueba'];
        await enqueue(() => io.sendRaw(cfg.printerName, buildTicket(lines, { codepage: cfg.codepage, columns: cfg.columns, cut: cfg.cutEnabled, tearFeed: cfg.tearFeed, areaWidth: cfg.areaWidth, leftMargin: cfg.leftMargin })));
        return send(res, 200, { ok: true }, allowed);
      }
      return send(res, 404, { ok: false, error: 'Ruta inexistente.' }, allowed);
    } catch (e) {
      const status = e.status ?? 502; // 502: el servicio vive pero la impresora/spooler falló
      log('error', 'fallo de impresión', { terminal, error: e.message, path: url.pathname });
      return send(res, status, { ok: false, error: e.message }, allowed);
    }
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const cfg = loadConfig();
  createServer(createApp(cfg)).listen(cfg.port, cfg.host, () =>
    console.log(JSON.stringify({ level: 'info', msg: 'pos-print-service listo', host: cfg.host, port: cfg.port, printer: cfg.printerName, token: cfg.token ? 'sí' : 'no' })));
}
