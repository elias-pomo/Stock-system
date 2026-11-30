/**
 * Datos DEMO para desarrollo. Nunca cargar datos de negocios reales acá.
 * Crea un negocio de ejemplo con un admin y un vendedor. Si ya existe, no hace nada.
 * La contraseña de los usuarios demo sale de SEED_DEMO_PASSWORD (en local, por defecto "demo12345").
 */
import "dotenv/config";

import { hashPassword } from "better-auth/crypto";

import { prisma } from "../src/server/db/client";
import { businessSettingsSchema } from "../src/server/validation/business";

const DEMO_SLUG = "demo-kiosco";

async function main() {
  const password =
    process.env.SEED_DEMO_PASSWORD ?? (process.env.NODE_ENV === "production" ? "" : "demo12345");
  if (password.length < 8) {
    throw new Error("Definí SEED_DEMO_PASSWORD (mínimo 8 caracteres) para cargar los datos demo.");
  }

  if (await prisma.business.findUnique({ where: { slug: DEMO_SLUG } })) {
    console.log("Seed: el negocio demo ya existe, no se cambió nada.");
    return;
  }

  const passwordHash = await hashPassword(password);
  await prisma.$transaction(async (tx) => {
    const business = await tx.business.create({
      data: {
        name: "Kiosco Demo (datos de ejemplo)",
        slug: DEMO_SLUG,
        settings: businessSettingsSchema.parse({ maxSellerDiscountPercent: 10 }),
        branches: { create: { name: "Principal", isDefault: true } },
      },
    });
    const demoUsers = [
      { name: "Admin Demo", email: "admin@demo.local", role: "ADMIN" as const },
      { name: "Vendedor Demo", email: "vendedor@demo.local", role: "SELLER" as const },
    ];
    for (const demo of demoUsers) {
      const user = await tx.user.create({
        data: { ...demo, businessId: business.id, emailVerified: true },
      });
      await tx.account.create({
        data: {
          userId: user.id,
          accountId: user.id,
          providerId: "credential",
          password: passwordHash,
        },
      });
    }
  });
  console.log("Seed: negocio demo creado (admin@demo.local y vendedor@demo.local).");
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
