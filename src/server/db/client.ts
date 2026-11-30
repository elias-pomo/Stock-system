// Único lugar donde se crea el cliente de Prisma.
// Solo lo importa la capa de acceso a datos (src/server/db/); nunca un componente ni una acción.
import { PrismaPg } from "@prisma/adapter-pg";
import { attachDatabasePool } from "@vercel/functions";
import { Pool } from "pg";

import { PrismaClient } from "@/generated/prisma/client";

function createPrismaClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "Falta DATABASE_URL. Copiá .env.example a .env y completá la conexión de Neon.",
    );
  }
  const pool = new Pool({
    connectionString,
    // Si una conexión no se abre en 10 s, falla con error en vez de colgar la página.
    connectionTimeoutMillis: 10_000,
    // Las conexiones sin uso se cierran rápido: Neon corta las inactivas y en Vercel la función
    // se congela entre pedidos, así que una conexión vieja puede quedar muerta sin aviso.
    idleTimeoutMillis: 5_000,
    // Ninguna consulta puede quedar esperando para siempre.
    query_timeout: 30_000,
    keepAlive: true,
  });
  // En Vercel cierra las conexiones ociosas antes de que la función se suspenda. Fuera de Vercel
  // no hace nada.
  attachDatabasePool(pool);
  return new PrismaClient({ adapter: new PrismaPg(pool) });
}

// En desarrollo Next.js recarga los módulos: guardamos el cliente para no abrir conexiones de más.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
