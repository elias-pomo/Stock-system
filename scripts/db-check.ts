// Verifica que la aplicación se conecta a la base de Neon. Uso: npm run db:check
import "dotenv/config";

import { prisma } from "../src/server/db/client";

async function main() {
  const [row] = await prisma.$queryRaw<{ now: Date }[]>`SELECT now() AS now`;
  console.log(`Conexión OK. Hora del servidor de base (UTC): ${row?.now.toISOString()}`);
}

main()
  .catch((error: unknown) => {
    console.error("No se pudo conectar a la base:", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
