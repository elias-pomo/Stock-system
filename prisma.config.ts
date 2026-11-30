import "dotenv/config";
import { defineConfig } from "prisma/config";

// La CLI de Prisma (migraciones, seed) usa la conexión directa de Neon, sin pooler.
// La aplicación usa DATABASE_URL (con pooler) desde src/server/db/client.ts.
// Se usa process.env en vez de env() para que `prisma generate` funcione sin base (por ejemplo en el CI).
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? "",
  },
});
