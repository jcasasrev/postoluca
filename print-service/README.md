# Servicio local de impresión (ESC/POS, 75 mm)

Corre en **la PC que tiene la impresora** (no en el servidor): recibe el ticket del POS por HTTP en `127.0.0.1:4888` y lo envía en modo RAW a la impresora térmica instalada en Windows. Sin dependencias npm; requiere Node 18+ y PowerShell (incluido en Windows).

## Instalación
1. Instala la impresora en Windows (p. ej. `POS80`, puerto USB001) y verifica el nombre: `Get-Printer | Select Name,DriverName,PortName`.
2. Copia `.env.example` a `.env` y ajusta `PRINTER_NAME` y `ALLOWED_ORIGINS` (el origen exacto del POS).
3. `npm start` (dentro de `print-service/`). Para arrancar con Windows, regístralo como servicio (p. ej. NSSM: `nssm install PosPrint "C:\Program Files\nodejs\node.exe" src\server.js`, directorio de inicio `print-service/`).
4. En el POS, en `.env.local`: `VITE_PRINT_MODE=service`, `VITE_PRINT_URL=/print-service` y `VITE_PRINT_TOKEN` igual a `PRINT_TOKEN`.

## Impresión compartida (tablets, celulares y otras PC de la tienda)
Todos los equipos imprimen en la impresora de la PC principal. El POS no llama directo a `:4888`: llama a `/print-service/...` **del mismo sitio** y el servidor del POS (Vite, ver `vite.config.ts`) lo reenvía aquí.

```
Tablet/PC ──https──► ngrok ──► Vite (PC principal) ──/print-service──► 127.0.0.1:4888 ──► impresora
```

- Funciona aunque el POS se abra por **https** (ngrok): el navegador bloquearía una llamada directa a `http://IP:4888` (contenido mixto).
- El servicio sigue escuchando **solo en loopback**: no hay que abrir puertos.
- La clave `PRINT_TOKEN` (encabezado `X-Print-Token`) se exige en los `POST`; sin ella, `401`.
- Cada trabajo registra el equipo que lo envió (`X-Terminal`) en la bitácora.
- En el POS, menú de impresora → **Este equipo → Cambiar** (PIN de gerente): nombre del equipo y uso. **Caja** imprime y abre el cajón; **Terminal** solo imprime.

**Si Vite corre en otra PC distinta a la de la impresora**, en la PC de la impresora:
1. `.env`: `HOST=0.0.0.0` y `PRINT_TOKEN=...`.
2. IP fija (reserva DHCP en el router).
3. Firewall (PowerShell como administrador):
   `New-NetFirewallRule -DisplayName "POS Print 4888" -Direction Inbound -Protocol TCP -LocalPort 4888 -Action Allow -Profile Private -RemoteAddress LocalSubnet`

Y en la PC de Vite: `PRINT_SERVICE_TARGET=http://<IP de la impresora>:4888` en `.env.local`.

**Producción:** con ngrok la impresión depende de internet. Para imprimir sin conexión (AGENTS.md §14.1), sirve el POS desde la PC principal por https en la LAN (subdominio propio que resuelva a la IP local, con certificado); la misma ruta `/print-service` sigue funcionando.

## API
| Método | Ruta | Cuerpo | Uso |
|---|---|---|---|
| GET | `/health` | — | Estado real de la impresora (`ready`, `state`: idle/offline/not_installed…). |
| GET | `/printers` | — | Impresoras instaladas en Windows. |
| POST | `/print/ticket` | `{ "lines": string[], "openDrawer"?: boolean }` | Imprime (CP858, 40 col., área de 60 mm), corta y opcionalmente abre el cajón. |
| POST | `/drawer/open` | — | Abre el cajón sin imprimir. |
| POST | `/print/test` | — | Página de prueba (acentos, ñ, ancho de 40 columnas). |

Errores: `400` payload inválido, `401` clave inválida, `403` origen no autorizado, `502` la impresora/spooler falló. El POS encola los trabajos con 5xx o sin respuesta y los reintenta (nunca se descartan en silencio).

## Seguridad
Escucha solo en loopback por defecto (`HOST`), clave compartida opcional (`PRINT_TOKEN`), CORS con lista blanca para llamadas directas desde el navegador, cuerpo máx. 64 KB, máx. 500 líneas de 200 caracteres. El nombre de la impresora sale de la configuración, nunca del cliente, y no se ejecuta texto del cliente en ningún shell.

## Pruebas
`npm test` (Node `node:test`): codificación CP858, comandos ESC/POS y rutas HTTP con la impresora simulada.
