# POS Rodada — Frontend v1: especificación de diseño

Fecha: 2026-10-30 · Estado: pendiente de revisión del usuario

## 1. Intención y alcance
Construir el frontend completo del POS multiempresa de Grupo Rodada, fiel al mockup `mockup/` (8 vistas + login), con **datos de prueba locales**. El backend (BFF) y la conexión a la API del sistema actual se desarrollan después, en otro proyecto; la UI no debe cambiar cuando eso ocurra.

Éxito = (a) todas las vistas del mockup funcionan en React con datos semilla, (b) las reglas de negocio de AGENTS.md listadas en §5 se cumplen, (c) cambiar Dexie por Axios→BFF solo requiere nuevas implementaciones de repositorio.

Fuera de v1: BFF, API real, Redis/BullMQ, cifrado de Dexie, ESC/POS real, timbrado real, MFA.

## 2. Decisiones
| Tema | Decisión |
|---|---|
| Alcance | Las 8 vistas del mockup + login |
| Datos | Seeds locales en Dexie (2 empresas × 2 sucursales, tomadas del mockup) |
| Tema | Naranja `#FF8000` (AGENTS.md §23); layout del mockup; tokens `--pine-*` → escala naranja; ticket en papel crema |
| Stack | React 19, Vite, TypeScript, Zustand, Axios, Dexie; Vitest + Playwright |
| Fuentes | Archivo, Archivo Narrow, Courier Prime (ya en `mockup/fonts`) |

## 3. Arquitectura
```
UI (React) → stores Zustand → repositorios (interfaces) → Dexie + seeds   (v1)
                                                         → Axios → BFF     (futuro)
```
Estructura `src/`: `app/`, `domain/`, `data/{repositories,seed,outbox}`, `stores/`, `features/<vista>/`, `ui/`, `styles/`.

Fronteras:
- `domain/`: funciones puras y tipos (dinero en centavos, IVA `total - total/1.16`, carrito, promociones, folios, estado de traslado, arqueo). Sin React ni Dexie.
- `data/repositories/`: una interfaz por agregado; toda operación recibe `companyId`. Implementación Dexie en v1.
- `stores/`: estado de sesión, empresa, carrito, turno y conexión.
- `features/`: solo importan de `domain`, `stores`, `data/repositories` y `ui`.

## 4. Datos y offline
- Montos en centavos (entero). Identificadores ULID en objetos propios.
- Toda escritura genera `Idempotency-Key` estable y se registra en `outbox`; "sincronizar" es un simulador que drena la cola y puede devolver rechazos de prueba (stock, crédito, folio) que se muestran uno a uno al cajero; nunca se descartan en silencio.
- Folios: contador local simulando al sistema actual (serie por empresa/sucursal), aislado detrás de `FolioRepository` para sustituirlo por la API.
- Toggle de conexión (como el mockup) para probar el modo offline; facturación y factura global se bloquean sin conexión.

## 5. Reglas de negocio cubiertas
- Aislamiento por empresa; carrito sin mezclar empresas; cambio de empresa solo con turno cerrado.
- Venta: público en general por defecto; cliente solo para apartado, mayoreo o CFDI; búsqueda por código principal, nombre y código técnico en menos de 200 ms con índice local (≈5000 productos); ventas pendientes (pausar/rescatar); venta sin existencia solo con permiso.
- Pagos: efectivo, débito, crédito, transferencia, mixto, crédito de cliente con permiso; sin propinas; cambio calculado.
- Turno: apertura → corte X → corte Z; arqueo ciego por denominación; retiros e ingresos con autorización; el cierre no se bloquea por borradores.
- Devoluciones y cancelaciones con PIN de encargado; nota de crédito si el ticket está facturado.
- Crédito: límite, días, bloqueo por mora, desbloqueo con permiso. Apartados: 20 % de anticipo, sin mora ni cancelación automática, reserva de inventario, pagos parciales.
- Traslados: solicitud → surtido → tránsito → recepción, con recepción parcial.
- Facturación individual y global (reglas de §13.2), simuladas; excluye cancelados y ya facturados.
- Roles (§6.2) y permisos críticos (§6.3) aplicados en la UI.
- Impresión: vista previa de ticket 75 mm (área 60 mm) / 40 columnas; adaptador simulado del servicio local `:4888` con estado y reintento.
- Promociones: prioridad, vigencia, no acumulables (gana la de mayor beneficio); impuestos tras el descuento.

## 6. Manejo de errores
Los rechazos simulados del "sistema actual" se normalizan a un tipo `LegacyRejection { code, message, action }` que la UI presenta con su acción correctiva sin perder el carrito. Errores de validación en línea; acciones sensibles piden PIN de gerente y quedan en auditoría local (`pos_audit` simulada).

## 7. Pruebas y verificación
- Vitest sobre `domain/` (IVA y redondeo, promociones, carrito, traslados, arqueo, crédito).
- Playwright: venta → cobro → ticket; offline → outbox → sincronizar con rechazo; turno → corte Z; devolución con PIN; traslado completo; apartado y abono.
- Revisión visual vista por vista contra `mockup/index.html` con el tema naranja.

## 8. Orden de construcción
1. Scaffold + tokens naranja + shell + login. 2. `domain` + pruebas. 3. Repositorios + seeds. 4. Venta, pagos y ticket. 5. Turno y caja, devoluciones. 6. Pagos/cobranza, apartados, crédito. 7. Inventario y traslados. 8. Reportes, facturación, intercompany. 9. Offline/outbox y pulido.

## 9. Puntos abiertos (no bloquean v1)
- Contrato real de la API legacy (Fase 0): ajustará solo los repositorios.
- Política de redondeo fiscal exacta (por línea, reconciliada al total) a validar con fiscal.
- Tratamiento de anticipos de apartados y alcance de tarjeta/PCI.
