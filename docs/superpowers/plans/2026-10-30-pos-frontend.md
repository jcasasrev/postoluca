# POS Rodada Frontend v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir en React el frontend completo del POS Rodada (login + 8 vistas del mockup) con datos de prueba locales, listo para cambiar Dexie por Axios→BFF sin tocar la UI.

**Architecture:** `domain/` puro (sin React/Dexie) → repositorios (interfaces + implementación Dexie + seeds) → stores Zustand → `features/<vista>`. Toda escritura pasa por una outbox con `Idempotency-Key`; un simulador del "sistema actual" puede rechazar operaciones.

**Tech Stack:** React 19, Vite, TypeScript, Zustand, Axios, Dexie, Vitest, Playwright, fuentes locales de `mockup/fonts`.

**Spec:** `docs/superpowers/specs/2026-10-30-pos-frontend-design.md` (contexto funcional: `AGENTS.md`; contrato visual: `mockup/`)

## Global Constraints

- Montos en **centavos** (entero), moneda MXN; precios con IVA 16 % incluido; IVA = `total - total/1.16`.
- Tema naranja `#FF8000` (AGENTS.md §23); mismo layout del mockup; ticket en papel crema; fuentes Archivo, Archivo Narrow, Courier Prime.
- Ticket térmico 75 mm (área 60 mm) / 40 columnas; el ticket no sustituye al CFDI.
- Zona horaria America/Mexico_City; textos de UI en español (es-MX).
- Todo repositorio recibe `companyId`; nunca se mezclan empresas (carrito, búsqueda, reportes).
- `domain/` no importa React ni Dexie. `features/` solo importan `domain`, `stores`, `data/repositories`, `ui`.
- Identificadores propios ULID; folios simulados detrás de `FolioRepository`.
- Búsqueda local de productos < 200 ms con 5000 artículos.
- Sin propinas. Facturación y factura global no funcionan offline.
- Idioma de identificadores de código: inglés; textos visibles: español.

## Review Focus

1. Carrito vacío o total $0: el botón Cobrar queda deshabilitado y no se registra venta (Task 8).
2. Búsqueda con acentos/mayúsculas (`camara` encuentra `Cámara 29" Presta`) y sin resultados (Task 8).
3. Cobro en efectivo menor al total, o pago mixto cuya suma no iguala el total: se rechaza con mensaje (Task 9).
4. Sincronización con rechazo del "sistema actual": la operación permanece en la outbox y se muestra al cajero, nunca se descarta (Task 6).
5. Devolución mayor a lo vendido o segunda devolución de la misma partida: se bloquea (Task 11).
6. Cambio de empresa con turno abierto: bloqueado (Task 7).

---

## Estructura de archivos

```
package.json, vite.config.ts, tsconfig.json, playwright.config.ts, index.html
src/main.tsx
src/styles/{tokens.css,base.css,fonts.css}
src/domain/{money,cart,promotions,cash,credit,layaway,permissions,transfers,invoicing,types}.ts (+ *.test.ts)
src/data/db.ts                      Dexie schema
src/data/types.ts                   entidades persistidas
src/data/repositories/{index.ts,*.repo.ts}   interfaces + implementación Dexie
src/data/seed/{index.ts,bdc.ts,rlr.ts}
src/data/outbox.ts, src/data/legacySim.ts
src/stores/{session,company,cart,shift,connection}.ts
src/app/{App,Shell,Sidebar,Topbar,shortcuts}.tsx
src/ui/{Modal,Toast,Popover,Icon,Table,StatCard}.tsx
src/features/{login,venta,turno,inventario,devoluciones,pagos,reportes,facturacion,intercompany}/
e2e/*.spec.ts
```

---

### Task 1: Scaffold, tema naranja y git

**Files:** Create `package.json`, `vite.config.ts`, `tsconfig.json`, `playwright.config.ts`, `index.html`, `src/main.tsx`, `src/styles/{tokens,base,fonts}.css`, `public/fonts/*` (copia de `mockup/fonts`); Test `src/domain/smoke.test.ts`.

**Interfaces:** Produces: scripts `npm run dev|build|test|e2e`; tokens CSS `--accent-50…--accent-950` (escala naranja con `--accent-500: #FF8000`), `--ink`, `--paper`, `--canvas`, `--surface`, `--line`, `--ticket*` copiados del mockup.

- [ ] **Step 1:** En la carpeta del proyecto ejecutar `git init`; crear app Vite React-TS con dependencias `react@19 zustand axios dexie ulid` y dev `vitest @playwright/test @testing-library/react jsdom`.
- [ ] **Step 2:** Test fallido `smoke.test.ts`: `expect(getComputedStyleToken('--accent-500')).toBe('#FF8000')` leyendo `tokens.css` como texto. Correr `npx vitest run` → FAIL.
- [ ] **Step 3:** Crear `tokens.css` tomando de `mockup/styles.css` (líneas 31-50) las variables neutras y reemplazando `--pine-*` por `--accent-*` naranja; copiar el resto de reglas de `mockup/styles.css` a `base.css` sustituyendo `var(--pine-*)` por `var(--accent-*)`; `fonts.css` con `@font-face` apuntando a `public/fonts`.
- [ ] **Step 4:** `npx vitest run` → PASS; `npm run build` → éxito.
- [ ] **Step 5:** `git add -A && git commit -m "chore: scaffold React/Vite, tema naranja"`

### Task 2: Dominio — dinero e IVA

**Files:** Create `src/domain/money.ts`; Test `src/domain/money.test.ts`.

**Interfaces:** Produces: `formatMoney(cents: number): string`, `splitIva(totalCents: number): { subtotal: number; iva: number }`, `toCents(input: string): number`.

- [ ] **Step 1:** Tests: `splitIva(143700)` → `{ subtotal: 123879, iva: 19821 }`; `splitIva(0)` → ceros; `formatMoney(143700)` → `"$1,437.00"`; `formatMoney(-500)` → `"-$5.00"`; `toCents("1,437.5")` → `143750`; `toCents("abc")` → `0`.
- [ ] **Step 2:** Correr → FAIL.
- [ ] **Step 3:** Implementar; `iva = Math.round(total - total/1.16)`, `subtotal = total - iva`; formato con `Intl.NumberFormat('es-MX')`.
- [ ] **Step 4:** Correr → PASS. **Step 5:** commit `feat(domain): dinero e IVA`.

### Task 3: Dominio — carrito y promociones

**Files:** Create `src/domain/{types,cart,promotions}.ts`; Test `cart.test.ts`, `promotions.test.ts`.

**Interfaces:** Produces: `Product { id; sku; techCode?; name; family; price; service?; companyId }`, `CartLine { productId; qty; unitPrice }`, `addLine(lines, product): CartLine[]`, `changeQty(lines, productId, delta): CartLine[]` (qty 0 elimina), `cartTotal(lines): number`, `Promotion { id; kind: 'percent'|'qty'|'combo'; priority; validFrom; validTo; stackable: false; ... }`, `applyPromotions(lines, promos, now: Date): { lines; discount: number; applied: string[] }`.

- [ ] **Step 1:** Tests: agregar dos veces el mismo producto → qty 2; `changeQty(-1)` en qty 1 elimina; `cartTotal` suma `qty*unitPrice`; promoción vencida (`validTo < now`) no se aplica; entre dos promociones aplicables gana la de mayor descuento (no acumulables); impuestos se calculan sobre el total ya descontado.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar funciones puras e inmutables. **Step 4:** PASS. **Step 5:** commit.

### Task 4: Dominio — caja, crédito, apartados, permisos, traslados, facturación

**Files:** Create `src/domain/{cash,credit,layaway,permissions,transfers,invoicing}.ts` + tests.

**Interfaces:** Produces:
- `DENOMS` (11 valores del mockup: 100000…50 centavos), `countTotal(counts: number[]): number`, `cashDifference(counted, expected): number`.
- `canSellOnCredit(c: { limit; balance; overdue: boolean; blocked: boolean }, amount): { ok: boolean; reason?: 'limit'|'overdue'|'blocked' }`.
- `minLayawayDeposit(total): number` (= `Math.ceil(total*0.2)`).
- `Role = 'admin'|'store_manager'|'cashier'|'warehouse'|'supervisor'|'auditor'`, `can(role, permission): boolean` con la matriz de AGENTS.md §6.3.
- `transferStatus(t)`, `transferTotals(t)` con la lógica del mockup (`mockup/app.js` ≈ líneas 676-706): estados `solicitud|en_transito|recepcion_parcial|recibida`.
- `eligibleForGlobal(tickets): Ticket[]` (excluye cancelados y ya facturados individualmente), `globalInvoiceHeader(date)` → `{ rfc:'XAXX010101000', name:'PUBLICO EN GENERAL', cfdiUse:'S01', regime:'616', periodicity:'01' }`.

- [ ] **Step 1:** Tests con valores exactos: `minLayawayDeposit(243000)` → `48600`; crédito: balance+amount > limit → `{ok:false, reason:'limit'}`; `can('cashier','cancel_sale')` → false, `can('supervisor','cancel_sale')` → true; transfer sin guía → `solicitud`, con guía y 0 recibido → `en_transito`, parcial → `recepcion_parcial`, completa → `recibida`; global excluye `status in ['Cancelado','Facturado']`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS. **Step 5:** commit.

### Task 5: Datos — Dexie, repositorios y seeds

**Files:** Create `src/data/{db,types}.ts`, `src/data/repositories/{index,product,customer,sale,shift,transfer,payment,return,invoice,folio}.repo.ts`, `src/data/seed/{index,bdc,rlr}.ts`; Test `src/data/repositories/product.repo.test.ts` (con `fake-indexeddb`).

**Interfaces:** Consumes: tipos de `domain/types`. Produces: interfaz genérica `Repo` por agregado, p. ej. `ProductRepository { search(companyId, query, family?): Promise<Product[]>; byId(companyId, id): Promise<Product|undefined>; adjustStock(companyId, warehouse, id, delta): Promise<void> }`, `FolioRepository { next(companyId, branch, type): Promise<string> }`, `repos = { product, customer, sale, shift, transfer, payment, return, invoice, folio }` exportado desde `repositories/index.ts`; `seedIfEmpty(): Promise<void>`.

- [ ] **Step 1:** Tests: tras `seedIfEmpty`, `product.search('bdc','camara')` devuelve `Cámara 29" Presta` (normaliza acentos/mayúsculas); `search('rlr','camara')` no devuelve productos de `bdc` (aislamiento); `search` sobre 5000 productos sintéticos tarda < 200 ms; `folio.next` es monótono por empresa/sucursal.
- [ ] **Step 2:** FAIL. **Step 3:** Esquema Dexie con índices `[companyId+sku]`, `[companyId+name_norm]`; seeds portados de `mockup/app.js` (`COMPANIES`, líneas 32-358: productos, clientes, turnos, historial, traslados, apartados, pagos). **Step 4:** PASS. **Step 5:** commit.

### Task 6: Outbox, simulador del sistema actual y conexión

**Files:** Create `src/data/{outbox,legacySim}.ts`, `src/stores/connection.ts`; Test `outbox.test.ts`.

**Interfaces:** Produces: `enqueue(op: { type: 'sale'|'return'|'payment'|'cash'; companyId; payload }): Promise<OutboxItem>` (asigna `idempotencyKey` ULID estable), `drain(): Promise<{ ok: OutboxItem[]; rejected: Array<{ item: OutboxItem; rejection: LegacyRejection }> }>`, `LegacyRejection { code: 'STOCK'|'CREDIT'|'FOLIO'; message; action }`, store `useConnection { online; setOnline(b); pending: number }`.

- [ ] **Step 1:** Tests: encolar la misma operación dos veces con la misma clave no duplica; `drain()` con venta cuyo stock simulado es insuficiente devuelve `rejected` y el ítem **sigue en la cola** con `status:'rejected'` (Review Focus 4); `drain()` offline no hace nada.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar con tabla Dexie `outbox`; `legacySim` valida stock/crédito contra repos. **Step 4:** PASS. **Step 5:** commit.

### Task 7: Shell, login, sesión, empresa y kit de UI

**Files:** Create `src/app/{App,Shell,Sidebar,Topbar,shortcuts}.tsx`, `src/ui/{Modal,Toast,Popover,Icon,StatCard}.tsx`, `src/stores/{session,company}.ts`, `src/features/login/Login.tsx`; Test `src/stores/company.test.ts`, `e2e/login.spec.ts`.

**Interfaces:** Produces: `useSession { user; login(username, password): boolean; logout() }` con las cuentas demo `admin/admin123` y `cajero01/1234`; `useCompany { companyId; branch; switchCompany(id): { ok: boolean; reason?: 'shift_open' } }`; `<Icon name>` sobre el sprite del mockup; `useToast().show(msg)`; atajos F1–F4 y `/`.

- [ ] **Step 1:** Tests: `login('admin','x')` falla con mensaje; `switchCompany` con turno abierto → `{ok:false, reason:'shift_open'}` (Review Focus 6); e2e: login con `cajero01` entra a Venta y muestra "Caja".
- [ ] **Step 2:** FAIL. **Step 3:** Portar `#loginScreen` y sidebar/topbar de `mockup/index.html` (líneas 83-320) a componentes; navegación por vista en estado (sin router externo). **Step 4:** PASS (`npm test`, `npm run e2e -- login`). **Step 5:** commit.

### Task 8: Venta — catálogo, ticket, cliente y pendientes

**Files:** Create `src/features/venta/{Venta,Catalog,TicketRail,CustomerModal,PendingModal}.tsx`, `src/stores/cart.ts`; Test `src/stores/cart.test.ts`, `e2e/venta.spec.ts`.

**Interfaces:** Consumes: `repos.product.search`, `addLine/changeQty/cartTotal`, `splitIva`. Produces: `useCart { lines; customer; add(product); changeQty; park(): void; resume(id): void; clear() }`.

- [ ] **Step 1:** Tests: buscar `camara` muestra `Cámara 29" Presta`; búsqueda sin resultados muestra "Sin resultados"; con carrito vacío el botón Cobrar está `disabled` (Review Focus 1, 2); `park()` guarda el carrito y `resume` lo restaura; cliente por defecto "Público en general"; venta sin existencia solo si `can(role,'sell_without_stock')`.
- [ ] **Step 2:** FAIL. **Step 3:** Portar vista Venta (`mockup/index.html` 324-435) con familias, favoritos y atajos `/`, F2, F3, F4; ticket muestra Subtotal/IVA vía `splitIva`. **Step 4:** PASS. **Step 5:** commit.

### Task 9: Cobro, ticket imprimible y adaptador de impresora

**Files:** Create `src/features/venta/{PayModal,TicketPreview}.tsx`, `src/domain/payment.ts`, `src/data/printer.ts`; Test `src/domain/payment.test.ts`, `e2e/cobro.spec.ts`.

**Interfaces:** Produces: `validatePayment(total, payments: Array<{method; amount}>): { ok: boolean; change: number; error?: string }`, `renderTicket(sale, company): string[]` (líneas de 48 columnas), `printer.print(lines): Promise<{ ok: boolean; queued: boolean }>`.

- [ ] **Step 1:** Tests: efectivo 100 sobre total 143700 → `ok:false` (Review Focus 3); efectivo 150000 → `change: 6300`; mixto 50000 efectivo + 93700 tarjeta → ok; mixto que no suma → error; `renderTicket` ninguna línea excede 48 caracteres y contiene RFC, folio, caja y cajero; impresora apagada → `queued:true`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar; al cobrar: folio de `repos.folio`, guardar venta, descontar stock, encolar en outbox, imprimir. **Step 4:** PASS. **Step 5:** commit.

### Task 10: Turno y caja

**Files:** Create `src/features/turno/{Turno,BlindCount,CashMovements}.tsx`, `src/stores/shift.ts`; Test `src/domain/cash.test.ts` (ampliar), `e2e/turno.spec.ts`.

**Interfaces:** Produces: `useShift { shift; open(fund); cutX(): Report; cutZ(counts): Report; movement(kind:'in'|'out', amount, authorizedBy) }`.

- [ ] **Step 1:** Tests: arqueo ciego oculta esperado y diferencia hasta activar "Vista de gerente" (solo rol con permiso); corte X no cambia `shift.open`; corte Z cierra y bloquea ventas hasta abrir turno nuevo; el cierre **no** se bloquea por ventas pendientes; retiro exige autorizante.
- [ ] **Step 2:** FAIL. **Step 3:** Portar `#view-turno` (mockup 437-526). **Step 4:** PASS. **Step 5:** commit.

### Task 11: Devoluciones

**Files:** Create `src/features/devoluciones/Devoluciones.tsx`, `src/domain/returns.ts`; Test `src/domain/returns.test.ts`, `e2e/devoluciones.spec.ts`.

**Interfaces:** Produces: `validateReturn(sale, requested: Array<{ productId; qty }>): { ok: boolean; error?: string }`, `returnTotal(sale, requested): number`.

- [ ] **Step 1:** Tests: qty > vendido − ya devuelto → `ok:false` (Review Focus 5); segunda devolución completa de la misma partida → bloqueada; ticket facturado marca `creditNoteRequired: true`; reembolso en efectivo genera movimiento de caja negativo; registrar exige PIN de encargado; cambio de mercancía descuenta stock del producto nuevo.
- [ ] **Step 2:** FAIL. **Step 3:** Portar `#view-devoluciones` (mockup 635-751). **Step 4:** PASS. **Step 5:** commit.

### Task 12: Pagos y cobranza, crédito y apartados

**Files:** Create `src/features/pagos/{Pagos,PaymentModal,LayawayModal}.tsx`, `src/domain/allocation.ts`; Test `allocation.test.ts`, `e2e/apartado.spec.ts`.

**Interfaces:** Produces: `allocatePayment(amount, targets: Array<{ id; balance }>): { allocations; unapplied }` (aplica en orden de vencimiento). Consumes: `canSellOnCredit`, `minLayawayDeposit`.

- [ ] **Step 1:** Tests: abono mayor al saldo deja `unapplied`; apartado con anticipo < 20 % se rechaza; apartado reserva inventario; crédito excedido muestra rechazo definitivo y exige permiso de supervisor para excederlo; cliente en mora bloqueado hasta desbloqueo con permiso.
- [ ] **Step 2:** FAIL. **Step 3:** Portar `#view-pagos` (mockup 753+) con botones Apartado/Crédito del ticket. **Step 4:** PASS. **Step 5:** commit.

### Task 13: Inventario y traslados

**Files:** Create `src/features/inventario/{Inventario,StockTable,Transfers,RequestModal,FulfillModal,ReceiveModal}.tsx`; Test `e2e/traslados.spec.ts`.

**Interfaces:** Consumes: `transferStatus/transferTotals`, `repos.transfer`, `repos.product.adjustStock`.

- [ ] **Step 1:** Test e2e: crear pedido → surtir (genera guía, mueve stock a tránsito) → recibir parcial (queda diferencia en la misma guía) → recibir resto → estado `Recibida`; stock negativo bloqueado; ajuste exige motivo y autorización.
- [ ] **Step 2:** FAIL. **Step 3:** Portar vista Inventario con pestañas Existencias / Pedidos y traslados (mockup 528-633), filtros y búsqueda. **Step 4:** PASS. **Step 5:** commit.

### Task 14: Reportes

**Files:** Create `src/features/reportes/Reportes.tsx`, `src/domain/reports.ts`; Test `reports.test.ts`.

**Interfaces:** Produces: `salesByPayment(sales)`, `topProducts(sales, n)`, `dailySeries(sales, days)`; export CSV `exportCsv(rows): string`.

- [ ] **Step 1:** Tests: totales por forma de pago suman el total de ventas; `topProducts` ordena por ingreso; reporte filtra por empresa y sucursal; CSV escapa comas y comillas. **Step 2:** FAIL. **Step 3:** Portar vista Reportes del mockup. **Step 4:** PASS. **Step 5:** commit.

### Task 15: Facturación (simulada)

**Files:** Create `src/features/facturacion/{Facturacion,InvoiceModal,GlobalModal}.tsx`; Test `e2e/facturacion.spec.ts`.

**Interfaces:** Consumes: `eligibleForGlobal`, `globalInvoiceHeader`, `useConnection`.

- [ ] **Step 1:** Tests: offline → botones de facturar deshabilitados con aviso; factura individual exige RFC, uso CFDI y correo; global solo incluye tickets de la sucursal y el día seleccionados, excluyendo cancelados y facturados; global emitida no se puede emitir dos veces el mismo día/sucursal; cancelación genera nota de crédito y exige autorización.
- [ ] **Step 2:** FAIL. **Step 3:** Portar vista Facturación; UUID simulado. **Step 4:** PASS. **Step 5:** commit.

### Task 16: Intercompany

**Files:** Create `src/features/intercompany/Intercompany.tsx`; Test `e2e/intercompany.spec.ts`.

- [ ] **Step 1:** Test e2e: venta de `bdc` a `rlr` genera documento con el RFC vendedor/comprador correcto, requiere CFDI (simulado) y aparece como recepción pendiente en `rlr`; no mezcla catálogos (el comprador ve sus propios productos mapeados por SKU).
- [ ] **Step 2:** FAIL. **Step 3:** Portar vista Intercompany del mockup. **Step 4:** PASS. **Step 5:** commit.

### Task 17: Offline end-to-end y verificación visual

**Files:** Modify `src/app/Topbar.tsx`, `src/features/**`; Test `e2e/offline.spec.ts`.

- [ ] **Step 1:** Test e2e: activar "Simular sin conexión" → vender → contador de cola = 1 → desactivar → "Sincronizar ahora" → cola 0; con rechazo simulado de stock el ticket queda visible con su acción correctiva y el carrito no se pierde.
- [ ] **Step 2:** FAIL. **Step 3:** Cablear estado de conexión, panel de outbox y rechazos uno a uno. **Step 4:** Correr `npm test && npm run e2e` → todo PASS; recorrer cada vista junto a `mockup/index.html` y corregir diferencias visuales.
- [ ] **Step 5:** commit `feat: offline/outbox y pulido visual`.

---

## Self-review

- **Cobertura del spec:** §3 arquitectura (T1-6), §4 offline/folios (T5-6, T17), §5 reglas (T3-4, T8-16), §6 errores (T6, T17), §7 pruebas (cada tarea), §8 orden (mismo orden). Roles y permisos: T4, T7, T10-11.
- **Consistencia de tipos:** `Product`, `CartLine`, `LegacyRejection`, `transferStatus` y `validatePayment` se definen una vez y se consumen con el mismo nombre.
- **Riesgos conocidos:** el portado visual es la parte más grande (`mockup/app.js` ≈ 5.8k líneas); las tareas 8-16 deben leer el fragmento correspondiente del mockup para reproducir textos y estados.
