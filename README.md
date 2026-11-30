# [NOMBRE]

Sistema web de stock, ventas y métricas para locales comerciales. Multi-negocio, en la nube. Nombre técnico provisorio: Stock System.

La documentación del producto y la arquitectura está en [`docs/`](docs). Las reglas para trabajar en el repo están en [`CLAUDE.md`](CLAUDE.md).

## Requisitos

- Node.js 24 (ver `.nvmrc`) y npm.
- Una base PostgreSQL en [Neon](https://neon.tech) (para desarrollo, una branch `dev`).

## Primeros pasos

```bash
npm install
cp .env.example .env   # completar DATABASE_URL y DIRECT_URL con los datos de Neon
npm run db:check       # verifica la conexión a la base
npm run dev            # http://localhost:3000
```

La primera vez que corras las pruebas de punta a punta, instalá el navegador:

```bash
npx playwright install chromium
```

## Comandos

| Comando                     | Qué hace                                              |
| --------------------------- | ----------------------------------------------------- |
| `npm run dev`               | Levanta el proyecto en local                          |
| `npm run build`             | Build de producción                                   |
| `npm run start`             | Sirve el build de producción                          |
| `npm run lint`              | ESLint                                                |
| `npm run typecheck`         | Revisión de tipos de TypeScript                       |
| `npm run format`            | Formatea todo con Prettier                            |
| `npm run test`              | Pruebas de lógica (Vitest)                            |
| `npm run test:integration`  | Pruebas de aislamiento e ingreso contra la base       |
| `npm run test:e2e`          | Pruebas de punta a punta (Playwright, sobre el build) |
| `npm run check`             | Formato, lint, tipos y pruebas de lógica, todo junto  |
| `npm run db:check`          | Verifica la conexión con la base                      |
| `npm run db:migrate`        | Crea y aplica una migración en desarrollo             |
| `npm run db:deploy`         | Aplica las migraciones pendientes (producción)        |
| `npm run db:seed`           | Carga los datos demo                                  |
| `npm run create-superadmin` | Crea un usuario Hawken (ver `CLAUDE.md`)              |
| `npm run db:studio`         | Abre Prisma Studio para ver la base                   |

## Estructura

```
src/app/         Páginas (App Router)
src/components/  Componentes de interfaz (shadcn/ui en components/ui)
src/server/      Lógica del servidor: auth, db (único acceso a Prisma), services, validation
src/lib/         Utilidades: dinero, fechas, formato
src/styles/      theme.css: el único archivo de colores, radios y fuentes
prisma/          Esquema, migraciones y seed
tests/           unit, integration y e2e
```

## Despliegue

Vercel, conectado a este repo. Cada push a `main` publica en producción; cada rama genera una URL de pruebas. El CI de GitHub Actions corre formato, lint, tipos y pruebas en cada push.
