import "server-only";

import type { BusinessStatus, Prisma } from "@/generated/prisma/client";

import type { DbClient } from "./audit";
import { prisma } from "./client";

/**
 * Negocios. Lo usa el panel de Hawken (permiso business.viewAll / business.manage)
 * y la lectura del propio negocio, siempre por el id de la sesión.
 */

export type BusinessSummary = {
  id: string;
  name: string;
  slug: string;
  status: BusinessStatus;
  createdAt: Date;
  userCount: number;
  lastLoginAt: Date | null;
};

export async function listAllBusinesses(): Promise<BusinessSummary[]> {
  const businesses = await prisma.business.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      slug: true,
      status: true,
      createdAt: true,
      _count: { select: { users: true } },
      users: {
        select: { lastLoginAt: true },
        where: { lastLoginAt: { not: null } },
        orderBy: { lastLoginAt: "desc" },
        take: 1,
      },
    },
  });
  return businesses.map(({ _count, users, ...business }) => ({
    ...business,
    userCount: _count.users,
    lastLoginAt: users[0]?.lastLoginAt ?? null,
  }));
}

export async function slugExists(slug: string, db: DbClient = prisma): Promise<boolean> {
  const found = await db.business.findUnique({ where: { slug }, select: { id: true } });
  return found !== null;
}

/** Crea el negocio con su sucursal por defecto. */
export async function createBusinessWithDefaultBranch(
  db: DbClient,
  data: { name: string; slug: string; settings: object },
) {
  return db.business.create({
    data: {
      name: data.name,
      slug: data.slug,
      settings: data.settings,
      branches: { create: { name: "Principal", isDefault: true } },
    },
    select: { id: true, name: true, slug: true, status: true },
  });
}

export async function findBusinessById(businessId: string, db: DbClient = prisma) {
  return db.business.findUnique({
    where: { id: businessId },
    select: { id: true, name: true, slug: true, status: true },
  });
}

export async function setBusinessStatus(db: DbClient, businessId: string, status: BusinessStatus) {
  return db.business.update({
    where: { id: businessId },
    data: { status },
    select: { id: true, status: true },
  });
}

export async function getBusinessTimezone(businessId: string): Promise<string> {
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: { timezone: true },
  });
  return business?.timezone ?? "America/Argentina/Tucuman";
}

/** Nombre, zona horaria y configuración del negocio (para la caja y el ticket). */
export async function getBusinessProfile(businessId: string, db: DbClient = prisma) {
  return db.business.findUnique({
    where: { id: businessId },
    select: { name: true, timezone: true, settings: true },
  });
}

export async function updateBusinessSettings(
  db: DbClient,
  businessId: string,
  settings: Prisma.InputJsonObject,
) {
  await db.business.update({ where: { id: businessId }, data: { settings } });
}
