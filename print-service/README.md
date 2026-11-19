# Servicio local de impresión (ESC/POS, 75 mm)

Corre en **cada PC de caja** (no en el servidor): recibe el ticket del POS por HTTP en `127.0.0.1:4888` y lo envía en modo RAW a la impresora térmica instalada en Windows. Sin dependencias npm; requiere Node 18+ y PowerShell (incluido en Windows).

## Instalación
1. Instala la impresora en Windows (p. ej. `POS80`, puerto USB001) y verifica el nombre: `Get-Printer | Select Name,DriverName,PortName`.
2. Copia `.env.example` a `.env` y ajusta `PRINTER_NAME` y `ALLOWED_ORIGINS` (el origen exacto del POS).
3. `npm start` (dentro de `print-service/`). Para arrancar con Windows, regístralo como servicio (p. ej. NSSM: `nssm install PosPrint "C:\Program Files\nodejs\node.exe" src\server.js`, directorio de inicio `print-service/`).
4. En el POS, en `.env.local`: `VITE_PRINT_MODE=service` y `VITE_PRINT_URL=http://localhost:4888`.

## API
| Método | Ruta | Cuerpo | Uso |
|---|---|---|---|
| GET | `/health` | — | Estado real de la impresora (`ready`, `state`: idle/offline/not_installed…). |
| GET | `/printers` | — | Impresoras instaladas en Windows. |
| POST | `/print/ticket` | `{ "lines": string[], "openDrawer"?: boolean }` | Imprime (CP858, 40 col., área de 60 mm), corta y opcionalmente abre el cajón. |
| POST | `/drawer/open` | — | Abre el cajón sin imprimir. |
| POST | `/print/test` | — | Página de prueba (acentos, ñ, ancho de 40 columnas). |

Errores: `400` payload inválido, `403` origen no autorizado, `502` la impresora/spooler falló. El POS encola los trabajos con 5xx o sin respuesta y los reintenta (nunca se descartan en silencio).

## Seguridad
Escucha solo en loopback, CORS con lista blanca, cuerpo máx. 64 KB, máx. 500 líneas de 200 caracteres. El nombre de la impresora sale de la configuración, nunca del cliente, y no se ejecuta texto del cliente en ningún shell.

## Pruebas
`npm test` (Node `node:test`): codificación CP858, comandos ESC/POS y rutas HTTP con la impresora simulada.
