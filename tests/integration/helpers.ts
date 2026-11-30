import { randomUUID } from "node:crypto";

import type { AppSession } from "@/server/auth/types";
import { prisma } from "@/server/db/client";
import { createBusiness } from "@/server/services/businesses";

export const hawken: AppSession = { userId: "", businessId: null, role: "SUPERADMIN" };

/** Crea un usuario Hawken de prueba (para que la auditoría tenga un userId real). */
export async function createTestHawken(): Promise<AppSession> {
  const user = await prisma.user.create({
    data: {
      name: "Hawken prueba",
      email: `hawken-${randomUUID()}@test.local`,
      role: "SUPERADMIN",
    },
  });
  return { userId: user.id, businessId: null, role: "SUPERADMIN" };
}

/** Crea un negocio de prueba con su admin y devuelve la sesión de ese admin. */
export async function createTestBusiness(owner: AppSession, label: string) {
  const suffix = randomUUID().slice(0, 8);
  const { business, admin } = await createBusiness(owner, {
    name: `Prueba ${label} ${suffix}`,
    slug: `prueba-${label.toLowerCase()}-${suffix}`,
    adminName: `Admin ${label}`,
    adminEmail: `admin-${label.toLowerCase()}-${suffix}@test.local`,
    adminPassword: "clave-de-prueba-123",
  });
  const adminSession: AppSession = { userId: admin.id, businessId: business.id, role: "ADMIN" };
  return { business, admin, adminSession };
}

/** Borra todo lo creado por las pruebas: negocios de prueba y usuarios @test.local. */
export async function cleanup(businessIds: string[], userIds: string[] = []) {
  const userFilter = {
    OR: [{ businessId: { in: businessIds } }, { id: { in: userIds } }],
  };
  await prisma.auditLog.deleteMany({
    where: { OR: [{ businessId: { in: businessIds } }, { user: userFilter }] },
  });
  await prisma.stockMovement.deleteMany({ where: { businessId: { in: businessIds } } });
  await prisma.cashMovement.deleteMany({ where: { businessId: { in: businessIds } } });
  await prisma.payment.deleteMany({ where: { sale: { businessId: { in: businessIds } } } });
  await prisma.saleItem.deleteMany({ where: { sale: { businessId: { in: businessIds } } } });
  await prisma.sale.deleteMany({ where: { businessId: { in: businessIds } } });
  await prisma.cashSession.deleteMany({ where: { businessId: { in: businessIds } } });
  await prisma.purchaseItem.deleteMany({
    where: { purchase: { businessId: { in: businessIds } } },
  });
  await prisma.purchase.deleteMany({ where: { businessId: { in: businessIds } } });
  await prisma.supplier.deleteMany({ where: { businessId: { in: businessIds } } });
  await prisma.priceChange.deleteMany({ where: { businessId: { in: businessIds } } });
  await prisma.product.deleteMany({ where: { businessId: { in: businessIds } } });
  await prisma.category.deleteMany({ where: { businessId: { in: businessIds } } });
  await prisma.session.deleteMany({ where: { user: userFilter } });
  await prisma.account.deleteMany({ where: { user: userFilter } });
  await prisma.user.deleteMany({ where: userFilter });
  await prisma.branch.deleteMany({ where: { businessId: { in: businessIds } } });
  await prisma.business.deleteMany({ where: { id: { in: businessIds } } });
}
