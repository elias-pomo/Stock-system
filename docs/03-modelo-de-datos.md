# 03 · Modelo de datos

Punto de partida para `prisma/schema.prisma`. Los nombres de tablas y campos van en inglés. Toda tabla lleva `id`, `createdAt` y `updatedAt`; toda tabla de negocio lleva `businessId`.

## Convenciones

- **Dinero:** enteros en centavos (`priceCents`). $12.000 se guarda como `1200000`.
- **Cantidades:** enteros.
- **Fechas:** UTC en la base.
- **Borrado:** productos, clientes, proveedores y usuarios no se borran: se desactivan (`active = false`).
- **Snapshots:** la venta guarda copia de nombre, precio y costo de cada ítem.

## Plataforma

### Business

Negocio cliente. `name`, `slug`, `status` (active, suspended), `timezone`, `currency` (ARS), `settings` (ver abajo), `ticketCounter`.

Configuración por negocio:

- `allowNegativeStock`: vender sin stock (por defecto, no).
- `maxSellerDiscountPercent`: tope de descuento manual del vendedor.
- `ticketHeader` y `ticketFooter`: textos del ticket.
- `sessionTimeoutMinutes`.

### Branch

Sucursal. La v1 crea una por negocio (`isDefault = true`). `name`, `address`.

### User

`email` (único global), `name`, `role` (SUPERADMIN, ADMIN, SELLER), `businessId` (nulo para SUPERADMIN), `active`, `lastLoginAt`, `failedLoginCount`, `lockedUntil`. Además los campos que pide Better Auth: `emailVerified`, `image`.

- La contraseña no está en `User`: su hash se guarda en `Account` (`providerId = "credential"`), como lo maneja Better Auth (decidido 30/11/2026).
- `failedLoginCount` y `lockedUntil` implementan el límite de intentos: 5 fallidos seguidos bloquean la cuenta 15 minutos.

### Tablas de Better Auth

Las usa la librería de autenticación. Sus campos salen de `npx auth@1.7.29 generate` y no se renombran.

- `Session`: `token` (único), `userId`, `expiresAt`, `ipAddress`, `userAgent`. `updatedAt` funciona como "última actividad" para el cierre por inactividad.
- `Account`: credencial de cada usuario (`providerId`, `accountId`, `password` con hash).
- `Verification`: códigos temporales (no se usa en la v1).
- `RateLimit`: contador de pedidos por IP para limitar intentos de ingreso.

### AuditLog

`businessId`, `userId`, `action`, `entity`, `entityId`, `before`, `after` (JSON), `ip`, `createdAt`. Solo se agrega; nunca se edita ni se borra.

## Catálogo

### Category

`name`, `active`. Nombre único por negocio.

### Product

`name`, `barcode` (opcional), `sku` (código interno), `categoryId`, `priceCents`, `costCents`, `stock`, `minStock`, `active`.

- `barcode` y `sku` únicos por negocio cuando existen.
- Código interno automático (decidido 30/11/2026): todo producto tiene `sku`. Si al crear, editar o importar se deja vacío, se asigna el siguiente de 5 dígitos del negocio (00001 a 99999): el mayor código de 5 dígitos existente más 1. Se calcula al guardar, con el negocio bloqueado dentro de la transacción, para que dos altas simultáneas no repitan número. Se puede escribir un código propio; si es de 5 dígitos, la numeración sigue después de él. Al llegar a 99999 se pide cargarlo a mano.
- `stock` es un valor guardado para leer rápido. Solo lo modifica el servicio de stock, junto con un `StockMovement`. Hasta la Fase 3 los productos se crean con stock 0: el alta y la importación no cargan stock (decidido 30/11/2026).
- `priceCents` y `costCents` son precios finales con IVA incluido; no se discrimina el IVA en la v1 (decidido 30/11/2026).
- `categoryId` es opcional (producto sin categoría).
- Importación desde Excel: una fila con código de barras o código interno que ya existe en el negocio (o repetido en el archivo) se informa como error y no pisa el producto; una categoría que no existe se crea sola. Máximo 5000 filas y 4 MB por archivo.
- `costCents` es el costo de la última compra.

### PriceChange

Historial de precios. `productId`, `oldPriceCents`, `newPriceCents`, `userId`.

## Stock

### StockMovement

`productId`, `branchId`, `type`, `quantity` (con signo), `stockAfter`, `reason`, `note`, `userId`, `saleId` (Fase 4), `purchaseId`. Solo se agrega: nunca se edita ni se borra.

| type          | Signo | Origen                                      |
| ------------- | ----- | ------------------------------------------- |
| INITIAL       | +     | Carga inicial o importación                 |
| PURCHASE      | +     | Compra a proveedor                          |
| PURCHASE_VOID | −     | Anulación de compra (agregado en la Fase 3) |
| SALE          | −     | Venta                                       |
| SALE_VOID     | +     | Anulación de venta                          |
| ADJUSTMENT    | + o − | Ajuste manual con motivo                    |

Motivos de ajuste (`reason`): BREAKAGE, EXPIRED, THEFT, COUNT_DIFFERENCE, OTHER. En OTHER la nota es obligatoria.

Regla que se prueba: para cada producto, la suma de `quantity` de sus movimientos es igual a `Product.stock`.

### Supplier

`name`, `phone`, `taxId` (opcional), `notes`, `active`.

### Purchase

`supplierId`, `date`, `invoiceNumber` (opcional), `totalCents`, `userId`, `status` (CONFIRMED, VOIDED), `voidReason`, `voidedAt`, `voidedById`.

- Se guarda confirmada directamente: no hay borradores (decidido 30/11/2026).
- `date` es la fecha de la factura (puede ser pasada, no futura); `totalCents` lo calcula el servidor.

### PurchaseItem

`purchaseId`, `productId`, `quantity`, `unitCostCents`, `previousCostCents` (costo que tenía el producto antes de la compra).

Confirmar una compra crea los movimientos PURCHASE y actualiza `costCents` de cada producto, en una transacción. El costo es el de la última compra (pendiente #5 resuelto: opción A, 30/11/2026).

Anular una compra, en una transacción: marca la compra como VOIDED con motivo, usuario y hora; crea movimientos PURCHASE_VOID; y vuelve cada producto a `previousCostCents`, salvo que después haya otra compra confirmada de ese producto (en ese caso queda el costo de la más nueva). Si el stock quedaría negativo porque ya se vendió parte, la anulación se bloquea y se pide un ajuste: el stock nunca queda negativo (confirmado 30/11/2026).

## Caja

### CashSession

Turno de caja de un usuario. `branchId`, `userId`, `openedAt`, `openingCents`, `closedAt`, `expectedCents`, `countedCents`, `differenceCents`, `closingNote`, `status` (OPEN, CLOSED).

- Un usuario tiene como máximo una caja abierta.
- `expectedCents` = apertura + ventas en efectivo + ingresos − retiros − devoluciones en efectivo.

### CashMovement

Movimiento de efectivo que no es venta. `cashSessionId`, `type` (IN, OUT, REFUND), `amountCents` (siempre positivo), `reason`, `saleId` (solo REFUND), `userId`. Solo se agrega: no se edita ni se borra.

- REFUND es la devolución en efectivo al anular una venta: sale de la caja de la venta si sigue abierta; si ya cerró, de la caja abierta del admin que anula.
- Un retiro no puede superar el efectivo esperado en la caja.
- Cada usuario tiene como máximo una caja abierta (lo garantiza el servicio con un bloqueo por usuario). Una venta en curso comparte el bloqueo de la caja, así que la caja no se cierra a la mitad de una venta.

## Ventas

### Sale

`ticketNumber` (correlativo por negocio), `clientRequestId`, `cashSessionId`, `branchId`, `sellerId`, `customerId` (opcional, se agrega en la Fase 5), `subtotalCents`, `discountCents`, `totalCents`, `status` (COMPLETED, VOIDED), `voidedAt`, `voidedById`, `voidReason`.

- `clientRequestId` lo genera la caja en cada intento de cobro y es único por negocio: si el mismo cobro llega dos veces, se devuelve la venta ya creada.
- `subtotalCents` es la suma de los ítems con su descuento; `discountCents` es el descuento a toda la venta; `totalCents` = subtotal − descuento.
- El servidor recalcula precios, descuentos y total con los datos de la base: lo que manda el navegador no tiene precios.
- El tope de descuento del vendedor se aplica sobre la suma de los ítems sin descuentos (Business.settings, por defecto 10%).
- El número de ticket se asigna dentro de la transacción de la venta: si la venta falla, no se pierde un número.

Reservados para ARCA, sin uso en la v1: `fiscalType`, `fiscalPointOfSale`, `fiscalNumber`, `cae`, `caeDueDate`.

### SaleItem

`saleId`, `productId`, `productName`, `quantity`, `unitPriceCents`, `unitCostCents`, `discountCents`, `promotionId` (opcional), `totalCents`.

### Payment

`saleId`, `method` (CASH, TRANSFER, DEBIT, CREDIT, QR, ACCOUNT), `amountCents`, `receivedCents` y `changeCents` (solo efectivo).

- La suma de los pagos es igual a `Sale.totalCents`.
- ACCOUNT exige `customerId` en la venta.

## Clientes y cuenta corriente

### Customer

`name`, `phone`, `creditLimitCents`, `balanceCents`, `notes`, `active`.

### AccountMovement

`customerId`, `type` (CHARGE, PAYMENT, CHARGE_VOID), `amountCents`, `saleId` (opcional), `paymentMethod` (en pagos), `cashSessionId`, `userId`, `balanceAfterCents`.

- `Customer.balanceCents` solo cambia junto con un `AccountMovement`.
- Un cargo no puede dejar el saldo por encima del límite, salvo que lo autorice un admin.
- Los pagos en efectivo de un cliente entran a la caja abierta de quien cobra.

## Promociones

### Promotion

`name`, `type`, `scope` (PRODUCT, CATEGORY), `productId` o `categoryId`, `startsAt`, `endsAt`, `active`, más los parámetros del tipo:

| type           | Parámetros                      | Ejemplo                         |
| -------------- | ------------------------------- | ------------------------------- |
| PERCENT        | `percent`                       | 10% en una categoría            |
| QUANTITY_PRICE | `minQuantity`, `unitPriceCents` | Llevando 3 o más, $900 cada uno |
| N_FOR_M        | `buyN`, `payM`                  | 2x1, 3x2                        |

- Las promos se calculan en el servidor al confirmar la venta.
- Si aplican dos promos al mismo ítem, se usa la que más le conviene al cliente. No se acumulan entre sí.
- El descuento manual se aplica después de la promo y respeta el tope del vendedor.

## Índices mínimos

- `Product`: (`businessId`, `barcode`), (`businessId`, `sku`), (`businessId`, `name`).
- `Sale`: (`businessId`, `createdAt`), (`businessId`, `sellerId`, `createdAt`), (`businessId`, `ticketNumber`) único.
- `SaleItem`: (`productId`), (`saleId`).
- `StockMovement`: (`businessId`, `productId`, `createdAt`).
- `AccountMovement`: (`businessId`, `customerId`, `createdAt`).

## Datos demo (`prisma/seed.ts`)

Un negocio marcado como demo, con 1 admin, 2 vendedores, unas 8 categorías, unos 150 productos y 60 días de ventas generadas, para poder ver métricas con volumen. Todo inventado y con nombres genéricos; ningún dato de un negocio real.
