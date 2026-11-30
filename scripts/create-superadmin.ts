/**
 * Crea un usuario Hawken (SUPERADMIN). Uso:
 *   npm run create-superadmin -- --email vos@ejemplo.com --name "Tu nombre"
 * La contraseña se lee de la variable SUPERADMIN_PASSWORD (no queda en el historial de la terminal):
 *   SUPERADMIN_PASSWORD="..." npm run create-superadmin -- --email ... --name ...
 */
import "dotenv/config";

import { parseArgs } from "node:util";

import { hashPassword } from "better-auth/crypto";

import { prisma } from "../src/server/db/client";
import { passwordSchema } from "../src/server/validation/user";

async function main() {
  const { values } = parseArgs({
    options: { email: { type: "string" }, name: { type: "string" } },
  });
  const email = values.email?.trim().toLowerCase();
  const name = values.name?.trim();
  const password = process.env.SUPERADMIN_PASSWORD ?? "";

  if (!email || !name) {
    throw new Error(
      'Faltan datos. Uso: npm run create-superadmin -- --email x@y.com --name "Nombre"',
    );
  }
  const parsedPassword = passwordSchema.safeParse(password);
  if (!parsedPassword.success) {
    throw new Error(
      `SUPERADMIN_PASSWORD no es válida: ${parsedPassword.error.issues[0]?.message ?? ""}`,
    );
  }
  // Muestra a qué base se conecta (solo el nombre del servidor, nunca la clave) para no crear
  // el usuario en desarrollo creyendo que es producción.
  const host = databaseHost();
  console.log(`Base de datos: ${host}`);
  if (await prisma.user.findUnique({ where: { email } })) {
    throw new Error(`Ya existe un usuario con el email ${email} en ${host}.`);
  }

  const passwordHash = await hashPassword(parsedPassword.data);
  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: { name, email, role: "SUPERADMIN", businessId: null, emailVerified: true },
    });
    await tx.account.create({
      data: {
        userId: created.id,
        accountId: created.id,
        providerId: "credential",
        password: passwordHash,
      },
    });
    await tx.auditLog.create({
      data: {
        businessId: null,
        userId: created.id,
        action: "user.create",
        entity: "user",
        entityId: created.id,
        after: { name, email, role: "SUPERADMIN", via: "script" },
      },
    });
    return created;
  });
  console.log(`Listo: se creó el usuario Hawken ${user.email} en ${host}.`);
}

function databaseHost(): string {
  try {
    return new URL(process.env.DATABASE_URL ?? "").hostname.split(".")[0] || "(desconocida)";
  } catch {
    return "(DATABASE_URL no es una URL válida)";
  }
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
