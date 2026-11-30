# 02 · Arquitectura

## Vista general

Un solo proyecto Next.js que sirve la interfaz y la lógica del servidor, contra una base PostgreSQL. No hay un backend separado en la v1.

```
Navegador (caja, admin, panel Hawken)
        │  HTTPS
Next.js: páginas + acciones del servidor
        │  capa de servicios (reglas de negocio y permisos)
        │  capa de acceso a datos (filtra por negocio)
PostgreSQL (Neon)
```

## Stack

| Capa          | Elección                                                                                     | Motivo                                                                                                                                           |
| ------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Framework     | Next.js con App Router y TypeScript estricto                                                 | Frontend y backend en un solo proyecto                                                                                                           |
| Base de datos | PostgreSQL en Neon                                                                           | Transacciones para venta y stock; consultas de reportes                                                                                          |
| ORM           | Prisma                                                                                       | Esquema tipado y migraciones versionadas                                                                                                         |
| Interfaz      | Tailwind CSS y shadcn/ui                                                                     | Componentes accesibles y editables                                                                                                               |
| Validación    | Zod                                                                                          | Mismo esquema para formularios y servidor                                                                                                        |
| Pruebas       | Vitest y Playwright                                                                          | Lógica y flujos completos                                                                                                                        |
| Hosting       | Vercel: plan gratuito (Hobby) mientras no haya clientes; plan Pro al sumar el primer negocio | Camino más directo para Next.js. El plan gratuito no permite uso comercial (decidido 30/11/2026)                                                 |
| Autenticación | Better Auth 1.7                                                                              | Email y contraseña, límite de intentos y roles; la mantiene el mismo equipo que Auth.js (decidido 30/11/2026)                                    |
| Excel         | `read-excel-file` (lectura) y `write-excel-file` (plantilla y exportaciones)                 | Livianas y mantenidas; se descartó ExcelJS (sin versiones desde 2023) y SheetJS (la versión de npm tiene fallas conocidas) (decidido 30/11/2026) |
| Paquetes      | npm                                                                                          | Viene con Node; sin herramientas extra                                                                                                           |

A definir en su fase (ver `06-pendientes.md`): gráficos.

## Multi-tenant

- Una sola base de datos compartida. Todas las tablas de negocio tienen la columna `businessId`.
- Una capa de acceso a datos (`src/server/db/`) es el único lugar que consulta Prisma. Cada función recibe el `businessId` de la sesión y lo agrega al filtro.
- Ningún componente ni acción llama a Prisma directo.
- Los índices y las restricciones únicas incluyen `businessId` (por ejemplo, código de barras único por negocio, no global).
- Pruebas automáticas de aislamiento: un usuario del negocio A no puede leer ni modificar nada del negocio B, tabla por tabla.
- Segunda barrera en la Fase 7: políticas de seguridad por fila (RLS) en PostgreSQL.

## Autenticación y sesión

- Ingreso con email y contraseña con Better Auth (`src/server/auth/auth.ts`). Sin registro público (`disableSignUp`): los usuarios los crean Hawken o el admin desde los servicios del servidor.
- La sesión es una cookie `HttpOnly` con un token guardado en la tabla `Session`. `getSessionState` (`src/server/auth/session.ts`) la valida contra la base en cada pedido y arma `userId`, `businessId` y `role`. Se lee solo en el servidor.
- Contraseñas con hash de Better Auth (`hashPassword`); no se implementa a mano.
- Límite de intentos: 5 fallidos seguidos bloquean la cuenta 15 minutos, y además hay un límite por IP (10 por minuto). Todo intento queda en la auditoría.
- Cierre por inactividad: `sessionTimeoutMinutes` de cada negocio (por defecto 480, un turno).
- Negocio suspendido: sus usuarios no pueden entrar, se cierran sus sesiones y ven el contacto de Hawken. Usuario desactivado: no puede entrar y se cierran sus sesiones.
- Con `cacheComponents` de Next.js 16, la sesión se lee dentro de un `<Suspense>`; las páginas protegidas llaman a `requirePageUser(roles)` y las acciones a `requireSession()` + `assertCan`.
- Modo soporte: Hawken entra a un negocio sin conocer contraseñas; cada entrada queda en la auditoría.

## Permisos

- Un solo archivo define qué puede hacer cada perfil (`src/server/auth/permissions.ts`), a partir de la tabla de `01-producto.md`.
- Cada servicio empieza con una verificación: `assertCan(session, 'sale.void', recurso)`.
- La interfaz usa el mismo archivo para mostrar u ocultar opciones, pero la verificación real es la del servidor.

## Estructura de carpetas

```
src/
  app/
    (auth)/login
    (pos)/caja                 Pantalla de venta
    (admin)/productos, stock, compras, clientes, promos, metricas, usuarios, configuracion
    (platform)/negocios        Panel de Hawken
  components/                  Componentes de interfaz
  server/
    auth/                      Sesión y permisos
    db/                        Acceso a datos, filtrado por negocio
    services/                  Reglas de negocio: sales, stock, cash, customers, promos, metrics
    validation/                Esquemas Zod
  lib/                         Dinero, fechas, formato
prisma/
  schema.prisma
  migrations/
  seed.ts                      Negocio demo con datos de ejemplo
tests/
  unit/  integration/  e2e/
docs/
```

## Operaciones críticas

### Registrar una venta

Todo dentro de una transacción de base de datos:

1. Verificar que el vendedor tiene una caja abierta.
2. Recalcular en el servidor precios, promos, descuentos y total. Lo que manda el navegador no se toma como válido.
3. Por cada ítem, descontar stock con una actualización condicional (`stock >= cantidad`). Si no alcanza y el negocio no permite vender sin stock, se cancela todo.
4. Crear la venta, sus ítems (con precio y costo copiados), los pagos y los movimientos de stock.
5. Si hay pago a cuenta corriente, verificar el límite del cliente y crear el cargo.
6. Asignar el número de ticket, correlativo por negocio.

Dos cajas que venden la última unidad a la vez: una sola lo logra; la otra recibe el aviso de falta de stock.

### Anular una venta

Transacción que marca la venta como anulada, crea movimientos de stock inversos, revierte el cargo de cuenta corriente y registra motivo, usuario y hora. Si la caja de esa venta ya cerró, solo puede anular el admin y la devolución sale como retiro de la caja actual.

## "Tiempo real"

- El stock cambia en el mismo instante en que se confirma la venta, porque es parte de la transacción.
- Las otras pantallas abiertas se actualizan solas con una consulta periódica (cada 10 a 15 segundos) y al volver a la pestaña.
- No se usan WebSockets en la v1. Si más adelante hace falta, se agrega sin cambiar el modelo.

## Métricas

- En la v1 se calculan con consultas SQL sobre ventas e ítems, con índices por negocio y fecha.
- Los rangos de fecha se arman en la zona horaria del negocio.
- Si un reporte tarda más de 1 segundo con datos reales, se agregan tablas de resumen diario. No antes.

## Seguridad

- Validación con Zod de toda entrada en el servidor.
- Protección contra ataques de fuerza bruta en el ingreso.
- Cabeceras de seguridad y cookies de sesión `HttpOnly`, `Secure` y `SameSite`.
- Auditoría de: ingresos, cambios de precio, ajustes de stock, anulaciones, cierres de caja, cambios de usuarios y entradas en modo soporte.
- Copias de seguridad: las automáticas de Neon más una exportación periódica. Se prueba restaurar una copia antes de entregar a un negocio real.
- Datos personales de clientes (nombre y teléfono): solo los necesarios, visibles solo dentro de su negocio.

## Entornos y despliegue

- Tres entornos: local, pruebas (preview) y producción, cada uno con su base.
- Cada cambio pasa por lint, tipos y pruebas antes de publicarse (CI en GitHub Actions).
- Las migraciones se aplican de forma automática al publicar y nunca se editan una vez aplicadas.
- Hosting en Vercel, conectado al repo de GitHub: cada push a `main` publica en producción y cada rama genera una URL de pruebas (preview).
- Antes de publicar el primer negocio real se pasa de Vercel Hobby a Vercel Pro.
- Bases por entorno en Neon: la branch de producción para Vercel Production; la de desarrollo para local y para los deploys de prueba (Vercel Preview).
- Las migraciones se aplican en cada deploy: `vercel.json` corre `npm run db:deploy` antes del build.
- Región: las funciones corren en São Paulo (`gru1`, en `vercel.json`), la misma zona que la base de Neon (`sa-east-1`). En Washington (`iad1`) cada pedido tardaba unos 0,9 s; en `gru1`, unos 0,3 s (medido 30/11/2026).

## Preparado para después

- **Sucursales:** las tablas de stock, caja y venta llevan `branchId` desde el inicio, con una sucursal por defecto por negocio.
- **ARCA:** la venta separa el comprobante interno del fiscal, con campos opcionales para tipo, punto de venta y CAE.
- **Variantes y peso:** las cantidades se guardan como enteros en la v1; el cambio a decimales queda documentado como migración futura.
