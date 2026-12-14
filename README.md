# POS Grupo Nahel (posversion2)

Punto de venta en React 19 + Vite + TypeScript + Zustand + Dexie. La especificación está en `AGENTS.md`.

## Desarrollo

```bash
npm install
cp .env.example .env.local   # ajustar valores
npm run dev                  # http://localhost:5173
npm test
```

Impresión: ver `print-service/README.md`.

## Publicar en Vercel

1. Importa este repositorio en Vercel (*Add New Project*). `vercel.json` ya define el build (`npm run build` → `dist/`).
2. **API:** `vercel.json` reenvía `/api/*` (la app usa `/api/postol`) a la API de Railway. El navegador habla con el mismo dominio, así que no hace falta CORS. **No definas `VITE_API_URL`.**
3. Captura las variables en *Settings → Environment Variables*. Se leen en el build: si cambias una, vuelve a publicar.

| Variable | Valor |
|---|---|
| `VITE_API_MODE` | `api` |
| `VITE_POS_KOSU` / `VITE_POS_KOBO` | `101` / `101` |
| `VITE_POS_SURTIDORA_KOSU` / `VITE_POS_SURTIDORA_KOBO` | `101` / `102` |
| `VITE_PRINT_MODE` | `service` |
| `VITE_PRINT_URL` | `/print-service` |
| `VITE_PRINT_TOKEN` | la misma clave de `print-service/.env` |
| `VITE_PRINT_POR_SUCURSAL` | `true` (cada sucursal imprime en su propia impresora) |
| `VITE_COBRAR_VISIBLE` | `false` (muestra «Enviar a caja») |
| `VITE_VENDER_SIN_EXISTENCIA` | `true` o `false` |

`main` se publica como producción y cada rama como vista previa.

## Impresión por sucursal

Cada sucursal tiene una PC de caja con su impresora, su print-service y un túnel de Cloudflare `impresora-<KOSU>.postoluca.app` → `HTTP 127.0.0.1:4888`.

```
App  →  /print-service/<KOSU>/...  →  (vercel.json)  →  https://impresora-<KOSU>.postoluca.app/...  →  print-service  →  impresora
```

- La app usa la sucursal (KOSU) de la modalidad con la que se inició sesión. En «Este equipo» (PIN de gerente) se puede fijar otra impresora, por ejemplo `005-2` para una segunda caja.
- Un ticket que queda en cola sale después en la impresora de la sucursal donde se hizo.
- **Sucursal nueva:** no requiere cambios de código ni de Vercel. Se instala el print-service con `ALLOWED_ORIGINS=https://www.postoluca.app,https://postoluca.app,https://postoluca.vercel.app` y se crea su túnel con el nombre `impresora-<KOSU>`.
- Sin código de sucursal, `/print-service/*` va a `impresora-005`.
