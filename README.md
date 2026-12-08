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
| `VITE_COBRAR_VISIBLE` | `false` (muestra «Enviar a caja») |
| `VITE_VENDER_SIN_EXISTENCIA` | `true` o `false` |

`main` se publica como producción y cada rama como vista previa.

> **Impresión:** Vercel no alcanza el print-service de la tienda. Mientras no exista una URL pública de la PC con la impresora (por ejemplo, un túnel con dominio fijo y un rewrite `/print-service/:path*`), los tickets quedan en cola en cada equipo.
