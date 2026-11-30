# 01 · Producto

## Qué resuelve

Un local comercial hoy anota ventas y stock en cuaderno, Excel o de memoria. Con el sistema, cada venta descuenta stock en el momento, la caja cierra con un arqueo y el dueño ve cuánto vendió, qué se mueve y cuánto ganó.

## A quién se vende

- Locales que venden productos por unidad con código: kioscos, almacenes, librerías, ferreterías chicas.
- Un solo local por negocio, con una o más cajas.
- Hawken da de alta cada negocio a mano. No hay registro público ni cobro automático.

## Decisiones tomadas (12/11/2026)

| Tema                | Decisión                                                                                                                     |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Entrega             | Una sola plataforma en la nube, con los datos de cada negocio aislados                                                       |
| Conexión            | Funciona solo con internet                                                                                                   |
| Facturación         | Ticket interno no fiscal. Sin ARCA en la v1                                                                                  |
| Sucursales          | Un local por negocio. El modelo queda preparado para sumar sucursales                                                        |
| Productos           | Por unidad. Sin talles, colores ni venta por peso                                                                            |
| Dispositivo de caja | PC con teclado y lector de códigos USB. Debe poder abrirse en celular                                                        |
| Caja                | Medios de pago, apertura y cierre, fiado, descuentos y promos                                                                |
| Stock               | Compras y proveedores, alertas de mínimo, importación desde Excel, ajustes con motivo                                        |
| Perfiles            | Hawken, admin y vendedor                                                                                                     |
| Métricas            | Ventas por período, productos y rotación, ganancia y margen, vendedores y horarios                                           |
| Ticket              | En pantalla, imprimible como PDF con la impresora común                                                                      |
| Anulaciones         | El vendedor puede anular sus propias ventas del día; el admin, cualquiera                                                    |
| Alta de negocios    | La hace Hawken desde su panel                                                                                                |
| Stack               | Next.js y PostgreSQL                                                                                                         |
| Negocio piloto      | Todavía no hay. Se construye con datos demo                                                                                  |
| Usuarios            | Cada usuario pertenece a un solo negocio (confirmado 30/11/2026)                                                             |
| Moneda y horario    | Pesos argentinos y zona horaria de Tucumán por defecto (confirmado 30/11/2026)                                               |
| Hawken              | No vende ni abre cajas (confirmado 30/11/2026)                                                                               |
| Precios e IVA       | Precios finales con IVA incluido, sin discriminar (decidido 30/11/2026)                                                      |
| Identidad visual    | Marca propia, sobria pero viva y actual, con la firma "por Hawken". Paleta provisoria en `src/styles/theme.css` (30/11/2026) |

## Perfiles

- **Hawken (superadmin).** Elias y su equipo. Crea negocios, crea al primer admin de cada uno, activa o suspende el acceso y puede entrar a ver cualquier negocio para dar soporte.
- **Admin.** El dueño o encargado del local. Maneja productos, stock, compras, proveedores, clientes, promos, usuarios vendedores, configuración y métricas.
- **Vendedor.** Abre y cierra su caja, vende, cobra y consulta stock. No ve costos ni ganancias.

## Permisos

| Acción                                         | Hawken | Admin          | Vendedor                            |
| ---------------------------------------------- | ------ | -------------- | ----------------------------------- |
| Crear, suspender y reactivar negocios          | Sí     | No             | No                                  |
| Ver datos de todos los negocios                | Sí     | No             | No                                  |
| Crear y desactivar usuarios del negocio        | Sí     | Sí             | No                                  |
| Crear y editar productos, categorías y precios | Sí     | Sí             | No                                  |
| Ver stock y precios de venta                   | Sí     | Sí             | Sí                                  |
| Ver costos, márgenes y ganancia                | Sí     | Sí             | No                                  |
| Registrar compras y proveedores                | Sí     | Sí             | No                                  |
| Ajustar stock con motivo                       | Sí     | Sí             | No                                  |
| Importar productos desde Excel                 | Sí     | Sí             | No                                  |
| Abrir y cerrar caja                            | No     | Sí             | Sí                                  |
| Vender y cobrar                                | No     | Sí             | Sí                                  |
| Aplicar descuento manual                       | No     | Sí             | Sí, hasta el tope que fije el admin |
| Anular una venta                               | No     | Sí, cualquiera | Solo propias y del día              |
| Ver todas las ventas y los cierres de caja     | No     | Sí             | Solo sus ventas del día             |
| Vender fiado y registrar pagos de clientes     | No     | Sí             | Sí                                  |
| Crear y editar clientes y su límite de fiado   | No     | Sí             | Solo crear                          |
| Crear promociones                              | No     | Sí             | No                                  |
| Ver métricas                                   | Sí     | Sí             | Solo sus ventas del día             |
| Cambiar configuración del negocio              | Sí     | Sí             | No                                  |
| Ver el registro de auditoría                   | Sí     | Sí             | No                                  |

Hawken no vende ni abre cajas: cuando entra a un negocio lo hace en modo soporte, y eso queda en la auditoría.

## Funciones de la v1

### Productos y stock

- Productos con nombre, código de barras, código interno, categoría, precio de venta, costo, stock y stock mínimo.
- Importación desde Excel con vista previa y reporte de filas con error.
- Movimientos de stock: carga inicial, compra, venta, anulación y ajuste.
- Ajustes con motivo obligatorio: rotura, vencimiento, robo, diferencia de inventario u otro.
- Alerta cuando un producto llega al mínimo o lo cruza.
- Proveedores y compras: cada compra suma stock y actualiza el costo.

### Caja y ventas

- Apertura de caja con monto inicial y cierre con arqueo: esperado, contado y diferencia.
- Ingresos y retiros de efectivo con motivo.
- Venta por lector de códigos, por búsqueda o por teclado.
- Medios de pago: efectivo, transferencia, débito, crédito, QR y cuenta corriente. Una venta puede combinar medios.
- Cálculo de vuelto en efectivo.
- Descuento por ítem o por venta, en porcentaje o monto.
- Promociones: porcentaje por producto o categoría, precio por cantidad y NxM (por ejemplo 2x1).
- Ticket en pantalla, imprimible o descargable como PDF.
- Anulación con motivo: devuelve el stock y revierte el cobro.

Decisiones de la Fase 4 (confirmadas 30/11/2026):

- El admin también vende y abre su propia caja. Cada usuario abre su caja; no hay cajas compartidas.
- Sin redondeo en efectivo: el vuelto se calcula exacto.
- Por defecto no se vende sin stock; el admin lo puede habilitar en Configuración.
- Tope de descuento del vendedor: arranca en 10% y lo cambia el admin. El admin no tiene tope.
- Cierre con arqueo ciego: se informa lo contado y recién después se ve lo esperado y la diferencia.
- Anular devuelve el stock y saca de la caja el efectivo cobrado. Si la caja de la venta ya cerró, solo anula el admin y la devolución sale de su caja abierta.
- Los medios de pago solo se registran: no hay conexión con bancos, posnet ni billeteras.
- El ticket lleva la leyenda "Comprobante no válido como factura". Se imprime desde el navegador en A4 o en papel angosto (80 mm).
- La cuenta corriente (fiado), los clientes y las promociones llegan en la Fase 5.

### Clientes y fiado

- Clientes con nombre, teléfono y límite de fiado.
- Venta a cuenta corriente, pagos parciales y saldo por cliente.

### Métricas

- Ventas por día, semana y mes: total, cantidad de tickets, ticket promedio y medios de pago.
- Productos más y menos vendidos, sin movimiento y días de stock restantes.
- Ganancia y margen por producto, categoría y período.
- Ventas por vendedor, por franja horaria y por día de la semana.
- Exportación a Excel de cada reporte.

### Plataforma

- Panel de Hawken con la lista de negocios, estado, último uso y cantidad de ventas.
- Registro de auditoría de acciones sensibles.

## Fuera de alcance en la v1

Queda anotado para versiones siguientes y no se construye ahora:

- Factura electrónica de ARCA.
- Funcionamiento sin internet.
- Varias sucursales y transferencias de stock.
- Productos con variantes o venta por peso.
- Impresora térmica de tickets.
- Integración con Mercado Pago o posnet.
- Registro público y cobro automático de la suscripción.
- Tienda online o catálogo público.
- App nativa para celular.
