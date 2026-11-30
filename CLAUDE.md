# CLAUDE.md

Guía permanente para trabajar en este repositorio. Leela completa antes de tocar código.

## Qué es este proyecto

Sistema web de stock, ventas y métricas para locales comerciales. Una sola plataforma en la nube con muchos negocios adentro (multi-tenant). Cada negocio carga su stock, cobra desde la caja y ve sus métricas. El nombre del sistema está pendiente (ver `docs/06-pendientes.md`); hasta definirlo usá `[NOMBRE]` en textos visibles.

Documentos de referencia, en este orden:

1. `docs/01-producto.md`: alcance, perfiles y permisos.
2. `docs/02-arquitectura.md`: stack, multi-tenant, seguridad y despliegue.
3. `docs/03-modelo-de-datos.md`: entidades y reglas de negocio.
4. `docs/04-pantallas.md`: pantallas por perfil y comportamiento de la caja.
5. `docs/05-fases.md`: orden de construcción y criterios de aceptación.
6. `docs/06-pendientes.md`: decisiones abiertas. No las resuelvas por tu cuenta.

Si algo de lo que pide Elias contradice estos documentos, avisá antes de hacerlo y proponé actualizar el documento.

## Cómo trabajar con Elias

- Es desarrollador full stack con poca experiencia. Hablale en español rioplatense, con voseo.
- Si hay que decidir algo, dale 2 opciones (nunca 3) y recomendá una. Datos concretos antes que adjetivos.
- Después de cada cambio de código, agregá una sección corta "Para que aprendas" que explique qué hiciste y por qué, en pocas líneas.
- No des nada por hecho. Si falta un dato, preguntá o marcá el supuesto como supuesto.
- Nunca inventes datos de negocios reales. Los datos de ejemplo se marcan como demo.

## Forma de trabajo

- Una fase por vez, en el orden de `docs/05-fases.md`. No adelantes funciones de fases posteriores.
- En cada fase: 1) leé los documentos que la fase indica, 2) proponé un plan corto y esperá el visto bueno, 3) implementá en pasos chicos, 4) escribí las pruebas, 5) corré lint, tipos y pruebas, 6) actualizá los documentos si algo cambió.
- Una fase está terminada solo cuando se cumplen todos sus criterios de aceptación y las pruebas pasan.
- Commits chicos, en español, con el formato `tipo: descripción` (feat, fix, refactor, test, docs, chore).
- Antes de instalar una dependencia nueva, decí cuál es, para qué sirve y qué alternativa descartaste.
- Las versiones de las librerías se eligen al crear el proyecto: usá la última estable y consultá su documentación oficial actual en vez de confiar en la memoria.

## Reglas que no se rompen

1. **Aislamiento entre negocios.** Toda consulta a datos de un negocio pasa por la capa de acceso que filtra por `businessId`. Nunca aceptes un `businessId` que venga del navegador: se toma de la sesión.
2. **Permisos en el servidor.** Ocultar un botón no es seguridad. Cada acción del servidor verifica perfil y negocio.
3. **El stock solo cambia con un movimiento.** No se edita la cantidad de un producto a mano: se crea un movimiento de stock dentro de la misma transacción.
4. **Venta y stock en una sola transacción.** Si falla algo, no queda ni la venta ni el descuento de stock.
5. **Las ventas no se borran ni se editan.** Se anulan, con motivo y con registro de quién y cuándo.
6. **Plata en centavos, como enteros.** Nunca números con coma para dinero.
7. **Precio y costo se copian a la venta.** Cambiar el precio de un producto no modifica ventas pasadas.
8. **Fechas en UTC en la base.** Se muestran en la zona horaria del negocio (por defecto `America/Argentina/Tucuman`).
9. **Sin secretos en el repo.** Las claves van en variables de entorno; `.env` está en `.gitignore` y existe un `.env.example` sin valores reales.
10. **Nada destructivo sin confirmar.** Borrar datos, resetear la base o reescribir el historial de git requiere el sí de Elias.

## Stack acordado

- Next.js con App Router y TypeScript en modo estricto.
- PostgreSQL en Neon, con Prisma como ORM y migraciones versionadas.
- Tailwind CSS y componentes accesibles (shadcn/ui).
- Zod para validar toda entrada en el servidor.
- Vitest para pruebas de lógica y Playwright para pruebas de punta a punta.

Autenticación, hosting y librerías de gráficos, Excel y PDF se definen en la fase que las usa (ver `docs/06-pendientes.md`).

## Comandos

Gestor de paquetes: npm. Node 24 (`.nvmrc`).

- Instalar: `npm install` (genera también el cliente de Prisma).
- Levantar en local: `npm run dev` → http://localhost:3000. Necesita `.env` (copiar de `.env.example`).
- Verificar la conexión con la base: `npm run db:check`.
- Migrar la base: `npm run db:migrate` (desarrollo) y `npm run db:deploy` (producción).
- Cargar datos demo: `npm run db:seed` (negocio "Kiosco Demo" con `admin@demo.local` y `vendedor@demo.local`; clave `SEED_DEMO_PASSWORD`, en local `demo12345`).
- Crear el primer usuario Hawken: `SUPERADMIN_PASSWORD="..." npm run create-superadmin -- --email x@y.com --name "Nombre"`. Sin más, usa la base de `.env` (desarrollo); para producción anteponé `DATABASE_URL="<url de producción>"` en el mismo comando (sintaxis de bash; en PowerShell se usa `$env:VAR = "..."`).
- Lint: `npm run lint`. Tipos: `npm run typecheck`. Formato: `npm run format`.
- Pruebas: `npm run test` (lógica, Vitest), `npm run test:integration` (aislamiento e ingreso contra la base de `DATABASE_URL`; crean y borran sus propios datos) y `npm run test:e2e` (Playwright sobre el build; la primera vez `npx playwright install chromium`).
- Todo junto antes de un commit: `npm run check`.
- Build: `npm run build`.

Notas:

- Prisma 7: la URL de la base no va en `schema.prisma` sino en `prisma.config.ts`. El cliente generado vive en `src/generated/prisma` (no se versiona) y solo se usa desde `src/server/db/`.
- npm 12 bloquea los scripts de instalación de las dependencias. Los permitidos están en `allowScripts` de `package.json`; al actualizar esbuild o Prisma hay que aprobar la versión nueva con `npm install-scripts approve <paquete>`.
- Next.js 16 trae su documentación en `node_modules/next/dist/docs/`; consultala antes de usar una API (ver `AGENTS.md`).

## Convenciones de código

- Código, nombres de variables y tablas en inglés; textos de la interfaz y documentación en español.
- La lógica de negocio vive en `src/server/` como funciones puras o servicios, no dentro de componentes.
- Cada servicio recibe el contexto de sesión (`userId`, `businessId`, `role`) como primer argumento.
- Los errores que ve el usuario están en español y dicen qué hacer ("No hay stock suficiente de X: quedan 2").
