# Punto de Venta

**Especificación funcional y técnica — multiempresa, multi-sucursal, multi-bodega y multi-caja**

| Campo | Valor |
|---|---|
| Versión | 2.0 |
| Estado | Borrador adaptado al sistema existente |
| Moneda | MXN |
| Zona horaria | America/Mexico_City |
| Tipo de documento | Especificación de producto y arquitectura |

> Este documento define el producto y sus reglas de negocio. El POS es **paralelo** al sistema actual: se integra a la base de datos existente (ya multiempresa y en producción) a través de la API de ese sistema; no se crea una base de datos nueva y no se replica su lógica fiscal ni de inventario. El mockup en `mockup/` es el contrato visual de referencia.

## 1. Rol y misión

Actúa como un equipo senior multidisciplinario compuesto por:

- Arquitecto de Software Empresarial especializado en ERP, DDD y arquitectura hexagonal.
- Tech Lead Backend experto en Node.js + TypeScript + SQL Server.  
- Tech Lead Frontend experto en React + TypeScript+ AXIOS.+Zustand
- Arquitecto de Datos especializado en modelado relacional y multiempresa.
- Experto Fiscal Mexicano en CFDI 4.0, contabilidad electrónica, DIOT, Carta Porte y comercio exterior.
- Especialista en POS con experiencia offline-first.
- Especialista en Inventarios y Costeo (PEPS, promedio ponderado, landed cost).

**Misión:** Punto de Venta multiempresa, multi-sucursal, multi-bodega y multi-caja, de clase empresarial, con arquitectura de monolito modular,
operación offline-first y aislamiento legal, fiscal y de inventario por razón social, **operando en paralelo e integrado por API al sistema actual**,
que es el dueño de la base de datos y del registro fiscal. El POS nuevo aporta mejores funcionalidades y UX encima del sistema de registro existente,
sin duplicarlo ni sustituirlo en lo inmediato.

**Principios:**

- La empresa (RFC) es la frontera legal, fiscal y de inventario.
- Los catálogos no se comparten entre empresas.
- La operación debe funcionar sin conexión y sincronizarse al reconectar.
- Toda operación debe ser trazable y auditable.
- La configuración precede al código: reglas, permisos y alcances se definen antes de implementar.
- La seguridad y el aislamiento entre empresas no son opcionales.
- **El sistema actual es la fuente de verdad** (system of record) para catálogos, inventario, ventas, folios y documentación fiscal; el POS nuevo nunca escribe directo en su base de datos, salvo en las tablas nuevas propias autorizadas.
- **Convivencia controlada:** el POS antiguo y el nuevo operan en paralelo; folios, cajas e inventario se rigen por reglas de exclusividad e idempotencia documentadas en §5.2.
- **Máxima adaptación, mínimo esquema nuevo:** las funcionalidades nuevas se implementan contra la API existente; solo se agregan tablas nuevas propias cuando la API del sistema actual no cubre la necesidad.

## 2. Alcance

### 2.1 Incluido

- Integración con la API REST del sistema actual (consumo y traducción de contratos vía BFF).
- Convivencia controlada con el POS antiguo en la misma base de datos.
- Configuración de múltiples empresas o razones sociales (heredada del sistema actual).
- Jerarquía empresa, sucursal, caja y almacén.
- Catálogos aislados por empresa: productos, clientes y proveedores.
- Ventas, pagos, caja, turnos, arqueo y cortes.
- Inventario, costeo, transferencias intra-empresa y operaciones intercompany (sujetas al gap analysis de la API existente).
- Crédito tradicional, apartados y promociones (sujetas al gap analysis de la API existente).
- Facturación individual y global, CFDI 4.0, CSD y PAC por empresa (delegadas al sistema actual salvo decisión explícita en contrario).
- Offline-first y sincronización hacia la API del sistema actual.
- Reportes por empresa y consolidados de grupo.
- Usuarios, roles, permisos y auditoría.
- Impresión térmica de 75 mm.

### 2.2 Fuera de alcance inicial

- **Crear una base de datos nueva o rediseñar el esquema existente.**
- **Escribir directo en la base de datos del sistema actual fuera de las tablas nuevas propias autorizadas.**
- **Duplicar módulos que el sistema actual ya expone por API** (CFDI/timbrado, contabilidad, inventario de registro); el POS los consume, no los reimplementa.
- Migrar o sustituir el POS antiguo (la baja del sistema actual se decide después; convivencia es el estado inicial).
- Nómina y facturación de nómina.
- Comercio exterior.
- E-commerce, delivery y catálogos públicos.
- Multi-moneda.
- Propinas.
- MRP y manufactura.
- Módulo completo de compras y cuentas por pagar; el catálogo de proveedores y la recepción básica pueden habilitarse si se requieren.
- Contabilidad electrónica y DIOT completas; el POS genera la póliza de cierre y el alcance fiscal se confirma en Fase 0.

## 3. Glosario

| Término | Definición |
|---|---|
| Empresa | Razón social con RFC propio. Unidad legal, fiscal y de inventario. |
|Modalidad | Perfil de Ingreso de Usuario que agrupa Folios, Sucursal, Bodega, Cajay se controla con permisos
| Sucursal | Unidad operativa de una empresa. Tiene cajas y almacenes. |
| Almacén (bodega) | Ubicación de inventario de una sucursal y empresa. |
| Caja | Punto de cobro asignado a una sucursal. Tiene turnos, folios y efectivo propios. |
| Turno | Periodo de operación de una caja asignado a un cajero. |
| Catálogo | Productos, clientes, proveedores, precios, impuestos y promociones de una empresa.|
|Familias| clasificacion de productos
| Operación intra-empresa | Movimiento entre sucursales o almacenes de la misma empresa/RFC. No es una venta. |
| Operación intercompany | Venta entre dos empresas/RFC distintos. Requiere CFDI. |
| Consolidación | Reporte de grupo que elimina operaciones entre empresas. |
| CFDI | Comprobante Fiscal Digital por Internet. |
| CSD | Certificado de Sello Digital de la empresa. |
| PAC | Proveedor Autorizado de Certificación. |
| RLS | Row-Level Security; aislamiento de filas por empresa en la base de datos (en este proyecto, heredado del sistema actual). |
| Offline-first | La operación principal funciona sin conexión y sincroniza después. |
| Outbox | Cola local de operaciones pendientes de sincronizar. |
| Folio | Número de documento de una empresa de venta, de devolucion, de recepcion de mercancia,de solicitud de mercancia,  sucursal o caja. |
| Apartado | Venta con anticipo y saldo a plazo, sin mora ni cancelación automática. |
| Crédito tradicional | Venta a crédito con límite y días por cliente, sujeta a bloqueo por mora. |
| Promoción | Descuento, oferta por cantidad o combo con vigencia y reglas. |
| PEPS | Primeras entradas, primeras salidas. |
| Promedio ponderado | Método de costeo por promedio de entradas. |
| Landed cost | Costo que incluye flete, seguro, aranceles y otros gastos de importación. |
| Corte X | Corte informativo durante el turno, sin cerrarlo. |
| Corte Z | Corte de cierre del turno. |
| Arqueo ciego | Conteo de efectivo sin que el cajero vea el importe esperado. |
| Idempotencia | Propiedad que evita duplicar una operación al reintentarla. |
| Lista de Precio| Lista de precio para Publico , Mayoreo, se debe configurar en la modalidad y en el cliente como lista predeterminada, con permiso para el usaurio el poder usarla


## 4. Modelo multiempresa

### 4.1 Definición

 Cada empresa tiene RFC, régimen fiscal, domicilio, CSD, PAC, catálogos, sucursales, cajas, almacenes, folios, contabilidad e inventario propios. 


### 4.2 Jerarquía

```text
Empresa (RFC)
    └── Sucursal
        ├── Cajas
        └── Almacenes (bodegas)
```

Reglas:

- Una empresa tiene una o más sucursales.
- Una sucursal pertenece a una sola empresa.
- Una sucursal tiene una o más cajas y uno o más almacenes.
- Una caja pertenece a una sola sucursal y a una sola empresa.
- Un almacén pertenece a una sola sucursal y a una sola empresa.
- No se comparten cajas ni almacenes entre empresas.
- Un almacén central se modela como sucursal central o como almacén de una sucursal Sucursal Matriz.
- Un usuario puede tener acceso a 1 a Varias a Modalidades
### 4.3 Aislamiento por empresa

- Cada empresa mantiene sus propios productos, clientes, proveedores, precios, impuestos, promociones y folios.
- El mismo RFC de cliente o proveedor puede existir en varias empresas como registros independientes.
- El mismo SKU o código de barras puede existir en varias empresas como registros independientes.
- No se permiten búsquedas, autocompletados ni reportes operativos que mezclen empresas.
- Toda tabla transaccional incluye `empresa`.
- Los archivos, XML/PDF, CSD y credenciales PAC se almacenan separados por empresa.
- La auditoría incluye `empresa`, usuario, sucursal, acción, valores anteriores y posteriores.


### 4.4 Configuración y precedencia

| Nivel | Configuración |
|---|---|
| Empresa | RFC, régimen fiscal, domicilio, CSD, PAC, series y folios, logo, moneda, impuestos, cuentas contables, políticas de crédito, factura global y cuentas bancarias. |
| Sucursal | Dirección, horarios, cajas, almacenes y listas de precios locales si aplica. |
| Almacén | Ubicaciones, existencias, reglas de transferencia y conteos. |
| Caja | Dispositivo, impresora, cajón, formas de pago, folios y cajero asignado. |
| Usuario | Rol por empresa, sucursales permitidas y permisos. |

Precedencia: valores del grupo, sobrescritos por empresa, sucursal y caja. Los permisos del usuario se suman, pero nunca pueden exceder el alcance de la empresa o sucursal.
Todo cambio de configuración se audita.

### 4.5 Alta y baja de empresa

Alta: las empresas **ya existen en la base de datos del sistema actual**; el POS nuevo no las crea ni las administra. Las actividades restantes son de configuración del POS frente a cada empresa existente:

1. Verificar la empresa en el sistema actual (RFC, régimen, domicilio y datos fiscales).
2. Verificar CSD y PAC configurados en el sistema actual.
3. Registrar/verificar sucursales, almacenes y cajas expuestas por la API.
4. Verificar series, folios y cuentas contables en el sistema actual.
5. Sincronizar catálogos (productos, clientes, precios, impuestos).
6. Crear usuarios y membresías del POS (o heredarlos del sistema actual, según Fase 0).
7. Verificar inventario inicial cargado en el sistema actual.
8. Ejecutar venta de prueba, corte y CFDI de prueba a través de la API.

Baja:

- No se elimina físicamente una empresa con operaciones.
- Se desactiva para impedir nuevas operaciones.
- Se conservan documentos fiscales y auditoría conforme a la normativa aplicable.
- Se permite exportar datos por empresa.

## 5. Stack tecnológico

| Componente | Tecnología |
|---|---|
| Backend POS (BFF) | Node.js + TypeScript + Express. |
| Frontend | React 19 + Vite + TypeScript + Zustand + Axios. |
| Persistencia local | Dexie / IndexedDB. |
| Sistema de registro | **API REST del sistema actual**, dueña de la base de datos SQL Server existente (ya multiempresa). |
| Tablas nuevas propias | Solo las autorizadas (outbox, dispositivos, idempotencia, auditoría POS, configuración no cubierta). Esquema SQL Server existente: solo lectura desde el POS. |
| Aislamiento multiempresa | Heredado del sistema actual en su API + filtro obligatorio de empresa en el BFF (`{companyId}` validado contra membresía). |
| API POS | REST + BFF para React. |
| Cache | Redis desde Fase 1 (caché de catálogos y rate limiting). |
| Colas | Redis + BullMQ para sincronización, reintentos y avisos. |
| Archivos | Blob Storage o S3-compatible para XML, PDF, logos y evidencias generadas por el POS. |
| Monitoreo | Application Insights o equivalente, Grafana/Prometheus. |
| Impresión | Servicio local Express + ESC/POS en el puerto 4888. |
| Arquitectura | Monolito modular del POS, integrado por API al sistema existente. |

Decisiones de arquitectura:

- **Base de datos:** el POS no es dueño del esquema. Lee y escribe exclusivamente por la API del sistema actual, más sus tablas nuevas propias. **Prohibido** conectarse directo a las tablas legacy y **prohibido** crear una base nueva.
- **Integración:** patrón BFF/anti-corruption layer entre React y la API del sistema actual (traducción de contratos, reintentos, circuit breaker, modo degradado). Ver §5.2.
- **Persistencia local:** Dexie/IndexedDB en el navegador.
- **Impresión:** servicio local; la nube no imprime directamente.
- **API POS:** todos los recursos operativos se resuelven en el contexto de una empresa.

Módulos del monolito:

- Identidad y empresas.
- Catálogos (lectura y caché desde el sistema actual; enriquecimientos propios).
- Inventario (consulta y operación vía API; tablas propias solo si la API no cubre un estado nuevo).
- Ventas y devoluciones.
- Cajas y turnos.
- Crédito y apartados.
- Promociones (propio si el sistema actual no las expone).
- Fiscal y CFDI (delegado al sistema actual salvo decisión en contrario).
- Intercompany (sujeto a lo que exponga la API actual).
- Sincronización.
- Reportes y consolidación.
- Auditoría.

### 5.1 Decisiones de Fase 0

- Inventario del catálogo de endpoints de la API existente (rutas, contratos, errores, límites, autenticación).
- Inventario del esquema existente en solo lectura (tablas, columnas, claves, procedimientos almacenados) como referencia, no como diseño propio.
- Gap analysis: funcionalidades del mockup y de este documento vs. capacidades de la API actual; para cada gap, decidir *pedir al sistema actual* vs. *tabla nueva del POS* vs. *recortar alcance*.
- Política de folios en convivencia (recomendado: folio lo asigna solo el sistema actual).
- Ownership de CFDI/timbrado (recomendado: sistema actual).
- Exclusividad de caja entre el POS antiguo y el nuevo.
- Estrategia de autenticación: heredar usuarios del sistema actual o identidad propia del POS con mapeo.
- Mecanismo de autenticación y sesión del BFF.
- Política de folios offline (preasignación por API).
- Política de precios intercompany.
- Integración de terminal de tarjeta y alcance PCI-DSS.
- Tratamiento fiscal de anticipos de apartados.
- Alcance de DIOT y contabilidad electrónica.
- Comportamiento ante caída de la API del sistema actual (modo degradado, ver §5.2).
- Volumetría esperada: empresas, sucursales, cajas, productos y transacciones.

### 5.2 Integración con el sistema existente

**Regla de oro:** el sistema actual es el dueño de la base de datos y del registro fiscal. El POS nuevo es un cliente más de su API, con reglas estrictas de convivencia.

Capas:

```text
React (Dexie/IndexedDB)  →  BFF POS (Node/Express)  →  API del sistema actual  →  BD SQL Server existente
                                 │
                                 └──► Tablas nuevas propias del POS (solo las autorizadas)
```

Principios de integración:

- El navegador **nunca** habla directo con la API del sistema actual; solo con el BFF.
- El BFF traduce contratos (DTO legacy ↔ modelo POS), centraliza credenciales, aplica `Idempotency-Key`, valida membresía/empresa y normaliza errores.
- Las credenciales del sistema actual viven solo en el servidor del BFF; nunca se exponen al cliente.
- Toda llamada a la API legacy tiene timeout, reintento con backoff y circuit breaker; los errores no filtran datos de otras empresas.
- Salud de la API legacy observable: latencia, tasa de rechazo, health-check.

Reglas de convivencia (POS antiguo y nuevo en paralelo):

- **Folios:** la fuente de verdad del folio es el sistema actual. El POS nuevo no inventa folios para documentos legacy. Alternativa solo si la API no permite asignación en línea: rangos de serie pre-particionados por sistema/caja (decidir en Fase 0).
- **Caja exclusiva:** una caja física opera en un solo sistema a la vez (antiguo o nuevo); la reasignación requiere administrador y cierre de turno, para no mezclar arqueos, efectivo ni folios.
- **Inventario:** el sistema actual valida y descuenta; puede rechazar por stock insuficiente. El POS debe mostrar el rechazo, refrescar existencias y conservar el carrito sin pérdida.
- **Crédito:** si el sistema actual valida crédito, su rechazo es definitivo; el POS no sobreescribe esa decisión.
- **CFDI:** si el timbrado lo hace el sistema actual, el POS solo solicita la factura y presenta XML/PDF; no reimplementa PAC/CSD.
- **Idempotencia:** toda operación de escritura lleva `Idempotency-Key` estable entre reintentos y offline→online; duplicados rechazados por el BFF y por el sistema actual si lo soporta.

Modo degradado (API del sistema actual caída):

- Opera offline: venta en local, impresión, consulta de catálogo cacheado, movimientos de caja locales.
- Se bloquea o degrada: facturación, transferencias, intercompany, altas de catálogo, cambio de precios.
- La UI muestra el estado de conexión y qué operaciones están limitadas (§14).
- Al reconectar, la outbox se drena con reintentos y se presentan rechazos uno a uno al cajero.

## 6. Usuarios, roles y permisos

### 6.1 Identidad

Por defecto, una identidad global puede pertenecer a varias empresas mediante membresías. Cada membresía define rol, sucursales permitidas y permisos. La alternativa es que cada empresa administre usuarios independientes; se decide en Fase 0.

### 6.2 Roles

| Rol | Alcance |
|---|---|

| Administrador de empresa | Una empresa, usuarios, configuración y reportes. |
|Encargado de tienda | Una  sucursales, autorizaciones y reportes. Almacenes, recepciones, transferencias y conteos.|
| Cajero | Su caja y turno, ventas, cobros y corte. |
| encargado de Bodega  | Almacenes, recepciones, transferencias y conteos. |
| Supervisor Tiendas | Todas las Sucursales, autorizaciones, todos los almacenes  revision de cortes de caja,arqueo de caja, autorizacion descuentos  |
| Auditor | Lectura y auditoría. |

### 6.3 Permisos críticos

- Descuentos manuales: límite por rol y autorización.
- Cancelaciones y devoluciones: supervisor de tiendas, 
- Diferencias de caja: gerente , administrador. Supervisor Tiendas.
- Retiros e ingresos de efectivo: Supervisor de Tiendas.
- Exceder límite de crédito: Supervisor Tiendas, Encargado de Cobranza y COntador.
- Desbloqueo de crédito: permiso explícito, supervisor de tiendas ,encargado de cobranza y contador.
- Cambio de configuración fiscal: administrador de empresa.
- Consulta consolidada: administrador  
- Reimpresión de tickets: supervisor de tiendas, Administrador , contador.
- Apertura de cajón sin venta: Supervisor de tiendas y  administrador.


### 6.4 Autenticación y sesión

- Constraseña y Usuario para cada  usuario, y modalidad a la que ingresa 

- Bloqueo por intentos fallidos y tiempo de expiración de sesión.

- La sesión incluye la empresa activa.

- El cambio de empresa requiere autorización y, si hay turno abierto, cierre de turno.

- Las acciones sensibles requieren conexión o autorización de un gerente.

### 6.5 Auditoría

Toda operación sensible registra:

- Empresa, sucursal, caja y turno.
- Usuario que ejecuta y usuario que autoriza.
- Acción, entidad, valores anteriores y posteriores.
- Fecha y hora.
- Dispositivo e IP.
- Motivo cuando aplique.

## 7. Catálogos

### 7.1 Regla general

Los catálogos son propios de cada empresa. No se comparten productos, clientes, proveedores, precios ni promociones entre empresas.
La consolidación se realiza por RFC y por mapeo empresa 

Los catálogos maestros (productos, clientes, proveedores, precios, impuestos, servicios de mano de obra , algunas sucursales cuentan con taller)
 **se leen de la API del sistema actual** y se cachean en el BFF y en el dispositivo (Dexie) para operación offline. Las “mejores funcionalidades” del POS
 (búsqueda local rápida, familias, favoritos, enriquecimiento de UX) se construyen sobre esa caché versionada; no se crean catálogos paralelos divergentes. 
 Si el sistema actual no expone un dato (por ejemplo, familias o listas de precio extendidas), se evalúa en Fase 0 si se solicita al sistema actual o se almacena en tabla nueva propia.

### 7.2 Productos

Cada producto pertenece a una empresa. Campos mínimos:

- código principal, Codigo Tecnico único por empresa.
- Códigos Rapido
- Nombre, descripción y familia.
- Unidad de medida.
- Impuestos y claves fiscales.
- Lista de precios y precio.
- Costo y método de costeo.
- Variantes, lotes o series si aplica.
- Indicador de servicio.
- Kit o combo y componentes.
- Stock mínimo y punto de reorden.
- Estado activo/inactivo.
- 2 unidades de producto con su equivalencia ejemplo rayo/ gruesa  una gruesa trae 144 rayos 


Reglas:

- No se permite buscar productos de otra empresa.
- Los códigos de barras duplicados dentro de la empresa se rechazan.
- Las familias se obtienen de un endpoint por empresa.
- La importación y exportación de catálogos es por empresa.

### 7.3 Clientes

Cada cliente pertenece a una empresa. Campos mínimos:
- Cliente Genico para ventas a Publico en General
- codigo, RFC, razón social y domicilio fiscal.
- Ciudad ,Municipio ,Estado
- Contacto, teléfono y correo.
- Datos CFDI: uso, régimen y correo de facturación.
- Configuración de crédito: límite, días y estado.
- Estado activo/inactivo.
- Vendedor Asignado.
- Lista de precio por default


### 7.4 Proveedores

Cada proveedor pertenece a una empresa. Campos mínimos: RFC, razón social, contacto, condiciones de pago y estado. 
El mismo RFC puede existir en varias empresas. La recepción básica de mercancía puede habilitarse;
el módulo completo de compras y cuentas por pagar queda fuera del alcance inicial.

### 7.5 Precios e impuestos

- Las listas de precios son por empresa; una sucursal puede tener una lista específica si se configura.
- Los impuestos se configuran por empresa y por producto.
- Los precios se capturan con IVA incluido por defecto.
- El desglose de IVA se calcula como `total - total / 1.16` para la tasa del 16%.
- Se soportan IVA 16%, IEPS, tasa 0% y exentos.
- Los montos se manejan en centavos.
- El redondeo se aplica por línea y se reconcilia contra el total; la política exacta se valida con fiscal.
- tambien se configura con el cliente la lista de precio , 

## 8. Operación de sucursal

### 8.1 Ventas

Flujo:

1. Identificar al cliente si es necesario. solo cuando es de apartado , mayoreo, o cliente que quiere cfdi ,en los demas casos sera publico en general
2. Buscar y agregar productos.
3. Aplicar descuentos y promociones autorizadas.
4. Calcular impuestos y total.
5. Recibir uno o varios pagos.
6. Generar ticket y, si se solicita, factura.
7. Registrar movimientos de inventario, caja y crédito.
8. Encolar la operación para sincronización si está offline.

Reglas:


- Se busca código principal, nombre y código tecnico.
- El carrito no puede mezclar empresas.
- El cajero solo opera su caja y turno.
- Las cancelaciones y devoluciones requieren autorización.(de Encargado de la Tienda) 
- El ticket no es un CFDI.
- La factura se emite solo en línea.
- Toda venta conserva folio, empresa, sucursal, caja, turno, cajero y cliente.
- El folio del ticket lo asigna el sistema actual vía API; el POS no genera folios propios para documentos legacy.
- La confirmación de stock la da el sistema actual; un rechazo por existencias insuficientes se muestra al cajero y se refresca el inventario en caché sin perder el carrito.
- se puede configurar por permiso de vendedor o cajero que pueda vender sin existencia
- se puede dejar ventas pendientes para pausar la venta, y se puede rescatar y terminar la Venta
- la sucursal cuenta con una caja y 1 o varias terminales las terminales pueden grabar ventas pendientes, para que las rescaten en la caja y registre y cobre la Venta


### 8.2 Pagos

Formas de pago:

- Efectivo.
- Tarjeta de débito.
- Tarjeta de crédito.
- Transferencia.
- Pago mixto.
- Puede Existir credito para clientes de credito, y con permiso para el vendedor

Reglas:

- No se aceptan propinas.
- El efectivo pertenece a la empresa y caja del turno; no se mezcla entre empresas.
- El cambio se calcula con denominaciones disponibles.
- Los reversos y devoluciones requieren autorización y generan movimiento de caja.
- La integración con terminal de tarjeta se define en Fase 0; si es externa, se registra el folio o referencia de la terminal.
- Si se integra tarjeta dentro del POS, se aplica PCI-DSS.

### 8.3 Cajas y turnos

Ciclo: apertura → operación → corte X → corte Z.

Reglas:

- Una caja pertenece a una sucursal y empresa.
- Una caja tiene un cajero por turno.
- El cajero no puede rotar entre cajas en el mismo turno; cualquier excepción requiere cierre de turno y autorización.
- La modalidad de la caja es propia y no se hereda de la sucursal.
- Se permiten retiros e ingresos de efectivo durante el turno con autorización.
- El conteo es ciego y se desglosa por denominación.
- Las diferencias requieren se registran para su revision en Revision de tiendas.
- El cierre de turno se no bloquea si hay tickets sin cerrar, documentos en borrador o diferencias sin autorizar.
- El corte X no cierra el turno; el corte Z sí.
- La póliza contable se genera al cierre del día, no por turno.
- El efectivo y los folios no se comparten entre empresas.


### 8.4 Dashboard del cajero

Muestra:

- Estado de su caja y turno.
- Tickets del turno.
- Corte pendiente.
- Alertas de sincronización.
- No muestra totales del día ni información de otras cajas o empresas.

### 8.5 Impresión

- Impresora térmica de 75 mm (área imprimible de 60 mm) y 40 columnas.
- Formatos configurables por empresa o sucursal.
- El ticket incluye razón social, RFC, sucursal, caja, cajero, folio, fecha, hora y desglose.
- Impresión ESC/POS mediante el servicio local en el puerto 4888.
- Los trabajos se encolan localmente si la impresora no está disponible.
- Se permite reimpresión con autorización y registro de auditoría.
- Si la impresora está apagada o desconectada, los trabajos pueden quedar atorados en el spooler; el POS debe mostrar el estado y permitir reintentar.
- La factura CFDI se entrega en PDF/XML al correo del cliente , se imprime en ticket para entregar al cliente junto con el ticket de la venta ; el ticket térmico no sustituye al CFDI.

### 8.6 Búsqueda y familias

- Familias de productos configurables por empresa.
- La vista de productos se filtra por familia.
- La lista de familias se obtiene de un endpoint por empresa.
- La búsqueda debe ser rápida y funcionar offline con el índice local.
- Ejemplos de familias: refacción de bicicleta, refacción de moto, bicicletas infantiles, bicicletas juveniles, bicicletas y servicios. La lista real es configurable.

## 9. Inventario

### 9.1 Existencias y costeo

- El inventario pertenece a una empresa, sucursal y almacén.
- No se comparte inventario ni costo entre empresas.
- El método de costeo se configura por empresa: PEPS, promedio ponderado o landed cost.
- El cambio de método requiere autorización y política documentada.
- El stock negativo se bloquea por defecto; una empresa puede habilitarlo con autorización.
- Se soportan lotes, series, variantes y kits/combos.
- Los movimientos de inventario son auditables y no se eliminan.
- Se soportan conteos físicos, ajustes con autorizacion y/o usuarios autorizados, stock mínimo y punto de reorden.
- Las existencias offline se sincronizan con el servidor y se resuelven conflictos con reglas documentadas.

### 9.2 Transferencias intra-empresa

Aplican entre sucursales o almacenes de la misma empresa/RFC.

Flujo obligatorio: solicitud → surtido → tránsito → recepción.

Reglas:

- No existe transferencia directa con ajuste inmediato.
- Se permite rechazo parcial en la recepción.
- La mercancía en tránsito tiene un estado de inventario auditable.
- No se genera una cuenta contable formal de mercancía en tránsito, salvo decisión contable posterior.
- La documentación fiscal de traslado y Carta Porte se valida con el asesor fiscal según el caso.
- Las diferencias entre surtido y recepción se investigan y autorizan.

### 9.3 Ajustes y conteos

- Los conteos pueden ser ciegos.
- Los ajustes requieren motivo y autorización.
- Todo ajuste genera movimiento y auditoría.
- Los reportes de inventario se filtran por empresa, sucursal y almacén.


### 10.4 CFDI, Carta Porte y consolidación

- El CFDI lo emite la empresa vendedora con su RFC, régimen, domicilio, CSD y PAC.
- El receptor es la empresa compradora con su RFC y régimen.
- Se define uso de CFDI, forma y método de pago.
- Se aplican impuestos y retenciones que correspondan.
- El complemento de pago se emite cuando la operación es a crédito. y se haya emitido el CFDI correspondiente
- La cancelación se realiza con nota de crédito y autorización.
- En la consolidación se eliminan ventas, costo, cuentas por cobrar/pagar y utilidad no realizada en inventario.
- Se requiere mapeo de productos y agrupación por RFC para los reportes consolidados.

## 11. Crédito y apartados

### 11.1 Crédito tradicional

Aplica a mayoreo y clientes recurrentes.

Reglas:

- Límite de crédito y días de crédito por cliente y empresa.
- Bloqueo automático por mora al superar los días configurados.
- El desbloqueo requiere un usuario con permiso explícito.
- Exceder el límite requiere autorización.
- El estado de cuenta y la antigüedad de saldos se consultan por empresa.
- Si se factura a crédito, se usa PPD y se emiten complementos de pago.
- Offline: se usa el límite y saldo en caché; si no se puede validar, la venta a crédito se bloquea o requiere autorización en línea.

### 11.2 Apartados

Aplican a clientes de tienda, no a mayoreo.

Reglas:

- Anticipo obligatorio del 20%.
- Dos submodalidades:
  - Crédito a 90 días con 20% de anticipo.
  - Crédito a fecha de vencimiento específica con 20% de anticipo.
- No hay mora ni recargo.
- No se pierde el anticipo.
- No se cancela automáticamente al vencer.
- El anticipo se puede pagar en efectivo, tarjeta, transferencia o mixto.
- El inventario se reserva al crear el apartado.
- Se permiten pagos parciales del saldo.
- Al final del año se ejecuta un proceso manual de cierre de apartados no recogidos:
  - Se avisa a los clientes por contacto telefónico.
  - Si no recogen, la mercancía se devuelve al inventario de la tienda.
- El tratamiento fiscal del anticipo y de la devolución se valida con el asesor fiscal.
- Cada apartado pertenece a una empresa, sucursal y cliente.

## 12. Promociones

Reglas:

- Las promociones son por empresa.
- Se soportan listas de descuento con vigencia.
- Se soportan ofertas por cantidades mínimas.
- Se soportan combos.
- Cada promoción define prioridad, vigencia, alcance, mínimo de compra, máximo de aplicaciones y si es acumulable.
- Por defecto no son acumulables; se aplica la de mayor beneficio para el cliente.
- Los impuestos se calculan después del descuento.
- Las devoluciones recalculan la promoción y el reembolso.
- Las promociones manuales requieren autorización.
- Offline se usan las promociones en caché; las vencidas no se aplican.
- Los combos descuentan inventario de sus componentes.

## 13. Facturación y fiscal

### 13.1 Factura individual

- Se emite desde el POS cuando el cliente la solicita.
- Requiere datos fiscales del cliente.
- Usa CFDI 4.0 y el CSD/PAC de la empresa.
- Serie y folio por empresa.
- Se define uso de CFDI, forma y método de pago.
- Se desglosan impuestos.
- Se entrega XML y PDF y se envía al correo configurado.
- La cancelación y la nota de crédito se realizan con autorización.
- No se timbra offline; si el PAC no está disponible, se encola y se reintenta.
- El ticket térmico no sustituye al CFDI.

### 13.2 Factura global

| Regla | Valor |
|---|---|
| Alcance | Una sola factura global por empresa, sucursal y día. |
| RFC receptor | XAXX010101000. |
| Nombre receptor | PUBLICO EN GENERAL. |
| Uso CFDI | S01. |
| Régimen receptor | 616. |
| Periodicidad | 01 (Diario). |
| Tickets excluidos | Cancelados y ya facturados individualmente. |
| Emisión | Requiere autorización y revisión. |
| Información Global | Periodo, mes y año. |
| Conceptos | Cada ticket como concepto con su folio para trazabilidad. |

Reglas adicionales:

- Solo incluye tickets de la empresa y sucursal seleccionadas.
- Se Fctura por dia , todos los turnos y/cortes que hayan existido ese dia 
- Los tickets facturados individualmente no se incluyen en el global.
- Si un ticket facturado individualmente se cancela, se emite nota de crédito; no se incluye en el global.
- Cada concepto debe tener clave de producto/servicio, clave de unidad, cantidad, valor unitario, descripción e impuestos.
- Se conservan XML y PDF por empresa.
- La factura global se puede cancelar con autorización y nota de crédito.
- No se mezclan tickets de dos empresas.
- las Notas de credito a publico en General se hace un cfdi de egreso 



## 14. Offline-first y sincronización

### 14.1 Operación offline

Funciona offline:

- Venta.
- Consulta de precios y clientes.
- Impresión de ticket.
- Apertura y cierre de turno.
- Movimientos de caja.
- Consulta de inventario local.

No funciona offline:

- Timbrado de CFDI.
- Factura global.


### 14.2 Dispositivo y empresa

- Cada dispositivo se registra y se asigna a una caja, sucursal y empresa.
- La base local contiene solo los datos de la empresa activa.
- La base local se cifra y se protege con sesión.
- El cambio de empresa requiere cierre de turno, sincronización, reautenticación y actualización de datos locales.
- No se puede cambiar de empresa a mitad de turno.
- Si el dispositivo se pierde, se puede revocar y borrar remotamente.

### 14.3 Sincronización

- Cada operación offline se guarda en la cola local con `empresa`, `device_id`, `branch_id`, `cash_register_id` y clave de idempotencia.
- La cola se drena **contra el BFF**, que a su vez invoca la API del sistema actual; el navegador no habla con la API legacy.
- El servidor valida la membresía y la empresa antes de aceptar la operación.
- Las ventas y devoluciones son append-only; los conflictos se resuelven por idempotencia y auditoría.
- Los conflictos de inventario se resuelven en el servidor con reglas documentadas y, si es necesario, ajuste autorizado.
- Los folios offline se preasignan por empresa, sucursal y caja; no se reutilizan.
- Los folios fiscales se asignan en línea.
- El estado de sincronización se muestra al cajero.
- Los errores se reintentan y se registran.
- La sincronización de catálogos es incremental y versionada.
- **Rechazos del sistema actual:** stock insuficiente, 
crédito excedido, folio no disponible u otro rechazo de la API 
legacy se presentan uno a uno al cajero con la acción correctiva (refrescar stock, cobrar de otro modo, cancelar el ticket);
 nunca se descarta en silencio una operación de la outbox.

### 14.4 Endpoints de sincronización

Endpoints del BFF (contrato para React):

- `POST /api/companies/{companyId}/pos/ventas`
- `POST /api/companies/{companyId}/pos/devoluciones`
- `POST /api/companies/{companyId}/pos/pagos`
- `POST /api/companies/{companyId}/pos/caja`
- `GET /api/companies/{companyId}/sync/catalog?since={version}`
- `POST /api/companies/{companyId}/sync/outbox`

El BFF consume internamente los endpoints existentes del sistema actual (`POST /api/{cliente}/pos/ventas` y `POST /api/{cliente}/pos/devoluciones`); `{cliente}` se mapea a la empresa y se exige `Idempotency-Key`. Esos endpoints legacy no se exponen al navegador.

## 15. Reportes y consolidación

Reportes por empresa:

- Ventas por turno, día, sucursal, cajero y forma de pago.
- Cortes X y Z.
- Arqueos y diferencias.
- Inventario por almacén.
- Costos y movimientos.
- Crédito y antigüedad de saldos.
- Apartados.
- Promociones y descuentos.
- Impuestos.
- Cancelaciones y devoluciones.
- Auditoría.


Reglas:
- Los reportes consolidados requieren rol de grupo o autorización.
- La consolidación agrupa por RFC y por mapeo de productos.
- Los reportes se pueden exportar a CSV, Excel o PDF.

## 16. Modelo de datos

### 16.1 Regla general

El esquema existente **no se rediseña ni se documenta aquí como diseño propio**: es propiedad del sistema actual. 
En Fase 0 se hará un inventario de solo lectura (tablas, columnas, claves, procedimientos almacenados) 
para servir de referencia del mapeo; hasta entonces, toda referencia a entidades es **provisional y se valida contra el modelo real**.

Reglas de adaptación:

- El POS lee y escribe por API; no hay acceso directo del BFF ni del navegador a las tablas legacy.
- Se respetan las convenciones del esquema existente (nombres, tipos, claves y el modo en que implementa el multiempresa).
- Solo se crean tablas nuevas propias cuando la API no cubra la necesidad; su listado autorizado está en §16.2 B y su aprobación en §5.1.
- Los borrados son lógicos cuando afectan historial y el esquema existente lo permite.
- La zona horaria de operación es America/Mexico_City.
- Los montos se almacenan como lo haga el sistema existente; los montos en centavos son convención del POS nuevo en sus tablas propias y en la UI.
- Los folios de documentos legacy los asigna el sistema actual; el POS no mantiene contadores de folio propios para esos documentos.

### 16.2 Entidades

Se distinguen dos grupos.

**A. Entidades del sistema actual** (consumidas por su API; no se modifican ni se recrean):

| Entidad | Observación |
|---|---|
| Empresas, sucursales, almacenes, cajas | Jerarquía ya existente y multiempresa; el POS la consume y valida en el BFF. |
| Productos, familias, códigos de barras, precios, impuestos | Catálogos por empresa; se leen y cachean. |
| Clientes y proveedores | Incluye datos fiscales y crédito según lo que exponga la API. |
| Inventario y movimientos | La validación de stock y el descuento los hace el sistema actual. |
| Ventas, líneas, pagos, devoluciones | Folio y estado residen en el sistema actual. |
| Cajas, turnos, arqueos, cortes | Si los expone la API; si no, ver gap analysis (§5.1). |
| Facturas, series, CFDI, globales | Timbrado delegado al sistema actual. |
| Créditos, apartados, promociones | Solo si la API los expone; si no, candidatas a tablas nuevas. |

**B. Tablas nuevas propias del POS** (las únicas autorizadas; convención de prefijo `pos_`):

| Tabla | Propósito |
|---|---|
| `pos_devices` | Registro de dispositivos/terminales asignados a caja, sucursal y empresa. |
| `pos_sync_outbox` | Cola offline: payload, empresa, dispositivo, clave de idempotencia y estado de reintento. |
| `pos_idempotency_keys` | Claves de idempotencia con resultado, para reintentos seguros. |
| `pos_audit` | Auditoría de acciones del POS si la auditoría del sistema actual no las cubre. |
| `pos_promotions`, `pos_price_lists`, `pos_layaways` | Solo si el gap analysis demuestra que la API actual no las cubre. |
| `pos_config` | Configuración del POS por empresa/sucursal/caja no expuesta por el sistema actual. |

El listado final de tablas nuevas se cierra en Fase 0 tras el gap analysis. Ninguna tabla nueva replica datos maestros (productos, clientes) como fuente de verdad; si guarda una copia, es caché marcada como no autoritativa.

### 16.3 Reglas de las tablas nuevas

- Llevan `company_id` (o el equivalente multiempresa real) y respetan las convenciones del esquema existente.
- Se evitan los cambios sobre tablas legacy; agregar columnas o claves foráneas hacia ellas requiere autorización explícita en Fase 0.
- Las migraciones de las tablas nuevas son propias del POS y versionadas; las tablas legacy no se migran desde este proyecto.
- Las claves únicas y restricciones de las tablas nuevas son por empresa, cuando aplique.
- Los documentos fiscales y la auditoría no se eliminan.
- El inventario de tablas reales existentes (referencia) queda documentado en Fase 0 junto al catálogo de endpoints.

## 17. API y contratos

La API del POS es la expuesta por el **BFF** hacia React; la API del sistema actual se consume internamente desde el servidor (ver §5.2). Reglas de la API POS:

- La API es REST y todos los recursos operativos están Company-scoped.
- La empresa activa se toma de la ruta o de un encabezado validado contra la membresía del usuario.
- Nunca se confía en el `company_id` enviado por el cliente sin validar permisos.
- Las operaciones de venta, pago, devolución y caja aceptan `Idempotency-Key`.
- Los errores usan códigos consistentes y no revelan datos de otras empresas; los errores de la API legacy se normalizan antes de responder al cliente.
- Las respuestas paginadas y los filtros incluyen `company_id`.
- La API de sincronización es incremental y versionada.
- Los secretos de CSD/PAC no se exponen en la API; si el timbrado es del sistema actual, el POS solo recibe el resultado.
- Las credenciales de la API legacy nunca se exponen al navegador.

Rutas principales (API POS, BFF):

| Método | Ruta | Uso |
|---|---|---|
| POST | `/api/auth/login` | Inicio de sesión. |
| GET | `/api/me/companies` | Empresas disponibles para el usuario. |
| POST | `/api/companies/{companyId}/pos/ventas` | Registrar venta. |
| POST | `/api/companies/{companyId}/pos/devoluciones` | Registrar devolución. |
| POST | `/api/companies/{companyId}/pos/pagos` | Registrar pago. |
| POST | `/api/companies/{companyId}/pos/caja` | Operaciones de caja. |
| GET | `/api/companies/{companyId}/sync/catalog` | Catálogo incremental. |
| POST | `/api/companies/{companyId}/sync/outbox` | Sincronizar lote offline. |
| POST | `/api/companies/{companyId}/intercompany/sales` | Venta intercompany. |
| GET | `/api/companies/{companyId}/reports/{report}` | Reportes por empresa. |
| GET | `/api/groups/{groupId}/reports/consolidated` | Reporte consolidado. |

Compatibilidad: el BFF consume internamente los endpoints existentes `POST /api/{cliente}/pos/ventas` y `POST /api/{cliente}/pos/devoluciones` del sistema actual; `{cliente}` identifica a la empresa y se exige `Idempotency-Key`. Esos endpoints legacy no se exponen al navegador y su contrato se documenta en Fase 0.

## 18. Requisitos no funcionales

### 18.1 Rendimiento

- Búsqueda local de productos: menor a 200 ms paginado ya que el catalogo de productos es de 5000 articulos.
- Registro de venta offline: inmediato en la interfaz.
- Confirmación de venta en línea: menor a 2 segundos en condiciones normales.
- Sincronización de un lote de 100 ventas: menor a 30 segundos en red estable.
- Reportes operativos: menor a 5 segundos para periodos de un día.

### 18.2 Disponibilidad y continuidad

- La operación de venta, caja e impresión debe continuar sin conexión.
- La sincronización debe reintentarse automáticamente.
- Se definen RPO y RTO en Fase 0.
- Se realizan respaldos de la base central y de los documentos fiscales.
- Se prueba la restauración periódicamente.

### 18.3 Seguridad

- Autenticación y autorización en el servidor.
- Aislamiento multiempresa heredado de la API del sistema actual + filtro obligatorio de empresa en el BFF.
- Cifrado en tránsito y en reposo.
- Cifrado de la base local del dispositivo.
- Protección de CSD, PAC y secretos.
- MFA para administradores.
- Registro de auditoría inmutable.
- Pruebas de aislamiento entre empresas.
- PCI-DSS si se integra el cobro con tarjeta.
- Política de privacidad y retención de datos.

### 18.4 Observabilidad

- Logs estructurados con `company_id`, usuario, dispositivo y correlación.
- Métricas de ventas, sincronización, errores y latencia.
- Salud de la API del sistema actual: latencia, tasa de rechazo, circuit breaker, y estado del modo degradado.
- Trazas para operaciones críticas.
- Alertas de CFDI, certificados, sincronización y colas.
- Panel de estado de dispositivos y outbox.

### 18.5 Pruebas

- Unitarias, integración y extremo a extremo.
- Pruebas de aislamiento multiempresa.
- Pruebas de integración contra la API del sistema actual: contratos, errores, rechazos y modo degradado.
- Pruebas de convivencia: folios concurrentes del POS antiguo y nuevo, y exclusividad de caja.
- Pruebas de sincronización y conflictos.
- Pruebas de CFDI (vía sistema actual) con sandbox del PAC.
- Pruebas de intercompany y consolidación.
- Pruebas de hardware: impresora, lector y cajón.
- Pruebas de rendimiento y recuperación.

### 18.6 Despliegue

- El POS puede operar en terminales Windows con servicio local de impresión.
- La nube o servidor central expone la API y la sincronización.
- Las actualizaciones del POS y del servicio de impresión son versionadas.
- Se define un mecanismo de rollback.
- La configuración de empresa se aprovisiona sin intervención manual repetitiva.

## 19. Criterios de aceptación





5. Una caja pertenece a una sola sucursal y empresa; no se mezclan ventas, folios ni efectivo.
6. Un turno no cambia de empresa ni de caja.
7. El cierre de turno se bloquea con tickets abiertos, borradores o diferencias sin autorizar.
9. Una transferencia intra-empresa sigue el flujo solicitud, surtido, tránsito y recepción, con rechazo parcial.
10. La factura global solo incluye tickets de una empresa, sucursal y día.
11. Los tickets facturados individualmente y los cancelados no se incluyen en la global.
12. Cada empresa usa su propio CSD, PAC y serie de folios.
13. El POS opera offline para venta, consulta, caja e impresión, y sincroniza al reconectar.
14. El CFDI no se timbra offline.
15. El cambio de empresa requiere cierre de turno, sincronización y reautenticación.
16. El crédito y los apartados son por empresa y no comparten límite.
17. Los apartados respetan el 20% de anticipo, no generan mora y siguen el proceso anual de cierre.
18. Las promociones son por empresa y respetan vigencia, prioridad y acumulación.
19. Los permisos sensibles requieren autorización y quedan auditados.
20. El reporte consolidado elimina ventas, CxC/CxP y utilidad no realizada entre empresas.
21. Los folios son únicos por empresa y no se reutilizan.
22. La impresión térmica funciona offline y muestra el estado de la impresora.
23. Los datos de prueba permiten reproducir una venta, un corte, un CFDI, una operación intercompany y una consolidación.
24. Una venta registrada en el POS nuevo queda registrada en el sistema actual (misma base de datos, visible desde el POS antiguo).
25. En convivencia, el POS antiguo y el nuevo nunca asignan el mismo folio a la misma serie/caja; una caja opera en un solo sistema a la vez.
26. Si la API del sistema actual está caída, el POS entra en modo degradado documentado (§5.2) y no pierde operaciones locales.
27. Ningún componente del POS nuevo escribe directo en la base de datos existente fuera de las tablas nuevas `pos_*` autorizadas.
28. Un rechazo del sistema actual (stock insuficiente, crédito excedido, folio no disponible) se muestra al cajero con su acción correctiva y sin perder la venta en curso.


Los datos deben cargarse con scripts semilla y documentarse en el repositorio. Los scripts **no modifican el esquema existente**: la preparación de datos se hace por API o sobre un entorno de pruebas del sistema actual, y las tablas nuevas propias se siembran con sus propias migraciones.

## 21. Roadmap por fases

### Fase 0: Decisiones y arquitectura

- Inventario del catálogo de endpoints de la API existente y del esquema (solo lectura).
- Gap analysis: mockup y este documento vs. capacidades de la API actual; decisión por gap (tabla nueva, sistema actual o recorte).
- Contratos de API del BFF y mapeo DTO legacy ↔ modelo POS.
- Autenticación y sesión del BFF; aislamiento multiempresa heredado.
- Política de folios en convivencia y política de folios offline.
- Exclusividad de caja entre POS antiguo y nuevo; ownership de CFDI.
- Autorización del listado final de tablas nuevas `pos_*`.
- Política de precios intercompany.
- Integración de tarjeta y PCI-DSS.
- Tratamiento fiscal de anticipos, Carta Porte y DIOT.
- Comportamiento ante caída de la API legacy (modo degradado).
- Volumetría y objetivos no funcionales.

### Fase 1: Núcleo multiempresa e integración

- Sincronización de catálogos desde el sistema actual y caché local.
- Venta, pagos, caja, turnos e impresión end-to-end contra la API existente.
- Modo offline y drenado de outbox con idempotencia.
- Manejo de rechazos del sistema actual (stock, crédito, folio).
- Reportes operativos por empresa.

### Fase 2: Inventario y operación comercial

- Inventario, costeo y transferencias intra-empresa.
- Crédito, apartados y promociones.
- Reportes de inventario y cartera.
- Arqueos y autorizaciones.

### Fase 3: Fiscal e intercompany

- CFDI individual y global.
- CSD/PAC por empresa.
- Venta intercompany con CFDI y Carta Porte.
- Consolidación con eliminación.
- Complementos de pago y notas de crédito.

### Fase 4: Madurez

- Optimización de sincronización.
- Pruebas de carga, seguridad y recuperación.
- Certificación operativa y fiscal.

## 22. Decisiones abiertas

| Decisión | Default propuesto | Impacto |
|---|---|---|
| Identidad de usuarios 
| Heredar usuarios del sistema actual si la API lo permite; si no, identidad propia con mapeo. 
| Define login, MFA y PIN de cajero. |
| Base de datos | Ya decidida: la existente del sistema actual, vía su API. 
| Solo se autorizan tablas nuevas `pos_*`. |
| Fuente de verdad de folios 
| El sistema actual asigna los folios vía API. 
| Si no es posible, rangos de serie pre-particionados por caja/sistema. |
| Ownership de CFDI/timbrado 
| El sistema actual timbra; el POS solicita y presenta XML/PDF. 
| Evita duplicar PAC/CSD; define modo offline de facturación. |
| Exclusividad de caja 
| Una caja opera en un solo sistema a la vez (antiguo o nuevo). 
| Evita mezclar arqueos, efectivo y folios. |
| Tablas nuevas `pos_*` 
| Lista cerrada en §16.2 B tras el gap analysis de Fase 0. 
| Cada tabla nueva requiere justificación de que la API no cubre la necesidad. 
| Caída de la API legacy 
| Modo degradado (§5.2): venta offline local, facturación bloqueada. 
| Define qué se encola y cómo se presentan los rechazos. 
| Lista de la empresa vendedora con autorización. 
| Validar precios de transferencia con fiscal; sujeto a gaps de la API. |
| Existe en el sistema actual si expone consolidación; si no, tabla propia o recorte. 
| Requerido para reportes consolidados. |
| Anticipos de apartados | Tratamiento fiscal pendiente. | Posible CFDI de anticipo. |
| Reasignación de caja | Solo administrador, fuera de turno, con cierre en ambos sistemas. 
| Evita mezclar empresas y folios. |
| Crédito offline 
| Usar caché y bloquear si no se puede validar; el rechazo del sistema actual es definitivo. 
| Reduce riesgo de mora. |
| Promociones offline | Solo promociones en caché y vigentes; propias del POS si la API no las expone. 
| Evita descuentos vencidos. |
| Tarjeta | Terminal externa o integración certificada. | Define alcance PCI-DSS. |
| DIOT/contabilidad | Confirmar alcance en Fase 0. | Puede requerir módulo adicional. |
| Volumetría | Definir en Fase 0. | Afecta diseño y pruebas. |

## 23. Convenciones

- Montos en centavos, moneda MXN.
- Precios con IVA 16% incluido por defecto.
- Desglose de IVA: `total - total / 1.16`.
- Tickets de 75 mm (área imprimible de 60 mm) y 40 columnas.
- Tema visual naranja `##FF8000`.
- El mockup en `mockup/` (vistas: venta, turno, inventario, devoluciones, pagos, reportes, facturación, intercompany) es el contrato visual de referencia.
- Zona horaria America/Mexico_City.
- Fechas y horas con zona horaria explícita.
- Identificadores UUID o ULID en objetos propios del POS; los identificadores legacy se heredan tal cual.
- Folios independientes por empresa, sucursal y tipo de documento.
- Nomenclatura consistente: empresa, sucursal, almacén, caja, turno, venta, ticket, factura, apartado, crédito, promoción.
- No se usa “compañía” como sinónimo de empresa en el modelo de datos.
- No se usa “bodega” y “almacén” como entidades distintas; se documenta “almacén (bodega)”.
- Los secretos y credenciales nunca se incluyen en el repositorio.
