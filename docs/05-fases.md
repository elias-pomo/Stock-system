# 05 · Fases de construcción

Ocho fases, en orden. Cada una deja algo que se puede usar y probar. No se empieza una fase sin cerrar la anterior.

Para arrancar cada fase en Claude Code, usar este mensaje:

> Leé `CLAUDE.md` y `docs/05-fases.md`. Vamos a hacer la Fase N. Antes de escribir código, leé los documentos que la fase indica, haceme las preguntas que tengas y proponeme un plan de pasos. Esperá mi visto bueno.

Los plazos no están estimados: dependen de las horas semanales disponibles (ver `06-pendientes.md`).

---

## Fase 0 · Base del proyecto

**Leer:** `02-arquitectura.md`, `06-pendientes.md` (hosting y autenticación).

**Tareas**

- Crear el proyecto Next.js con TypeScript estricto, Tailwind y shadcn/ui.
- Configurar ESLint, Prettier, Vitest y Playwright.
- Conectar Prisma con una base de desarrollo en Neon.
- Archivo de tema único para colores y tipografías.
- `.env.example`, `.gitignore` y README con los comandos.
- CI en GitHub Actions: lint, tipos y pruebas en cada push.
- Publicar una página vacía en el hosting elegido.
- Completar la sección Comandos de `CLAUDE.md`.

**Listo cuando**

- El proyecto levanta en local con un solo comando documentado.
- El CI pasa en verde.
- Hay una URL pública que muestra la página de inicio.

---

## Fase 1 · Acceso, negocios y perfiles

**Leer:** `01-producto.md` (perfiles y permisos), `02-arquitectura.md` (multi-tenant, autenticación), `03-modelo-de-datos.md` (plataforma).

**Tareas**

- Tablas `Business`, `Branch`, `User` y `AuditLog`.
- Ingreso con email y contraseña, cierre de sesión, límite de intentos.
- Archivo de permisos y función `assertCan`.
- Capa de acceso a datos con filtro por negocio.
- Panel de Hawken: listar, crear, suspender y reactivar negocios; crear el primer admin.
- Pantalla de usuarios del admin: crear y desactivar vendedores, cambiar claves.
- Menú y rutas protegidas según perfil. Pantalla de negocio suspendido.
- Script para crear el primer usuario Hawken.

**Listo cuando**

- Hawken crea un negocio y su admin; el admin entra y crea un vendedor.
- Un vendedor que escribe una ruta de admin recibe "sin permiso".
- Pruebas de aislamiento: un usuario del negocio A no accede a datos del B.
- Un negocio suspendido no puede entrar.
- Ingresos y cambios de usuarios quedan en la auditoría.

---

## Fase 2 · Productos e importación

**Leer:** `03-modelo-de-datos.md` (catálogo), `04-pantallas.md` (productos, importar).

**Tareas**

- Tablas `Category`, `Product` y `PriceChange`.
- Alta, edición y desactivación de productos y categorías.
- Lista con búsqueda por nombre y código, filtros y paginación.
- Historial de cambios de precio.
- Importación desde Excel: plantilla descargable, vista previa, validación por fila y reporte de errores.
- Consulta de stock para el vendedor, sin costos.

**Listo cuando**

- Se importan 500 productos desde la plantilla y las filas con error se informan sin frenar las correctas.
- No se pueden crear dos productos con el mismo código de barras en un negocio; en negocios distintos, sí.
- El vendedor ve precio y stock, y no ve el costo ni en pantalla ni en la respuesta del servidor.

---

## Fase 3 · Stock, proveedores y compras

**Leer:** `03-modelo-de-datos.md` (stock), `02-arquitectura.md` (operaciones críticas).

**Tareas**

- Tablas `StockMovement`, `Supplier`, `Purchase` y `PurchaseItem`.
- Servicio de stock: único lugar que modifica cantidades.
- La importación de la Fase 2 pasa a generar movimientos INITIAL.
- Ajuste de stock con motivo obligatorio.
- Proveedores y registro de compras; confirmar una compra suma stock y actualiza el costo.
- Vista de productos bajo mínimo y aviso en el inicio del admin.
- Historial de movimientos filtrable.

**Listo cuando**

- Para todo producto, la suma de sus movimientos es igual a su stock (prueba automática).
- Una compra confirmada sube el stock y el costo; una anulada los revierte.
- Un ajuste sin motivo se rechaza.
- Un producto que cruza el mínimo aparece en las alertas.

---

## Fase 4 · Caja y ventas

**Leer:** `02-arquitectura.md` (registrar y anular una venta), `03-modelo-de-datos.md` (caja y ventas), `04-pantallas.md` (la pantalla de venta completa).

Es la fase más larga y la que más pruebas necesita.

**Tareas**

- Tablas `CashSession`, `CashMovement`, `Sale`, `SaleItem` y `Payment`.
- Apertura de caja, ingresos y retiros, cierre con arqueo.
- Pantalla de venta con lector de códigos, búsqueda, carrito y atajos de teclado.
- Cobro con uno o varios medios de pago y cálculo de vuelto.
- Descuento manual por ítem y por venta, con el tope del vendedor.
- Servicio de venta en una transacción, con número de ticket correlativo.
- Ticket en pantalla y hoja de impresión.
- Ventas del día y anulación con motivo, según permisos.
- Vista de ventas y de cierres de caja para el admin.
- Actualización periódica del stock en pantallas abiertas.

**Listo cuando**

- Se completa una venta de 5 ítems solo con teclado y lector.
- Dos ventas simultáneas de la última unidad: una se confirma y la otra recibe falta de stock (prueba automática).
- Un doble envío no genera dos ventas.
- El total y los precios se recalculan en el servidor: un precio alterado desde el navegador se ignora.
- Anular una venta devuelve el stock y deja registro; un vendedor no puede anular la venta de otro ni una de otro día.
- El cierre de caja coincide con apertura + efectivo + ingresos − retiros.
- Con la conexión cortada, el carrito se conserva y no se puede cobrar.

---

## Fase 5 · Clientes, fiado y promociones

**Leer:** `03-modelo-de-datos.md` (clientes, promociones).

**Tareas**

- Tablas `Customer`, `AccountMovement` y `Promotion`.
- Clientes con límite de fiado; venta con medio de pago cuenta corriente.
- Cobro de deudas, pagos parciales y estado de cuenta por cliente.
- Promociones de los tres tipos, con vigencia; cálculo en el servidor.
- Las promos aplicadas se ven en el carrito y en el ticket.

**Listo cuando**

- El saldo de cada cliente es igual a la suma de sus movimientos (prueba automática).
- Una venta fiada por encima del límite se bloquea para el vendedor.
- Anular una venta fiada revierte el cargo.
- Cada tipo de promo tiene pruebas con casos límite: cantidades impares en 2x1, promo vencida, dos promos sobre el mismo producto.
- Un pago en efectivo de un cliente entra al arqueo de la caja.

---

## Fase 6 · Métricas

**Leer:** `04-pantallas.md` (métricas), `02-arquitectura.md` (métricas).

**Tareas**

- Ampliar los datos demo a 60 días de ventas.
- Los cuatro tableros: ventas, productos, ganancia, vendedores y horarios.
- Selector de período y comparación con el período anterior.
- Exportación a Excel de cada reporte.
- Inicio del admin con el resumen del día.
- Vista del vendedor con sus ventas del día.

**Listo cuando**

- Los totales de cada tablero coinciden con la suma de las ventas del período, sin contar anuladas (prueba automática).
- Los cortes de día respetan la zona horaria del negocio.
- Cada tablero carga en menos de 1 segundo con los datos demo.
- El vendedor no accede a ningún dato de ganancia.

---

## Fase 7 · Preparación para el primer negocio

**Leer:** `02-arquitectura.md` (seguridad, entornos).

**Tareas**

- Pantalla de auditoría para el admin.
- Políticas de seguridad por fila (RLS) en PostgreSQL como segunda barrera.
- Pruebas de punta a punta de los flujos principales: alta de negocio, importación, compra, venta, anulación, fiado y cierre de caja.
- Revisión de accesibilidad y de uso en celular.
- Copia de seguridad y prueba de restauración.
- Monitoreo de errores en producción.
- Guía de uso corta para admin y para vendedor.
- Negocio demo público para mostrar a posibles clientes.

**Listo cuando**

- Todas las pruebas pasan en el CI.
- Se restauró una copia de seguridad en un entorno de prueba.
- Una persona que no conoce el sistema completa una venta con la guía, sin ayuda.

---

## Después de la v1

En orden sugerido, a revisar con lo que pida el primer negocio real:

1. Impresora térmica de tickets.
2. Factura electrónica de ARCA.
3. Productos por peso y con variantes.
4. Varias sucursales.
5. Cobro con Mercado Pago.
6. Funcionamiento sin internet.
