import "server-only";

import type { Role } from "@/server/auth/types";

import type { DbClient } from "./audit";
import { prisma } from "./client";

/**
 * Usuarios de un negocio. Toda función recibe el businessId de la sesión
 * y lo incluye en el filtro: nunca se lee ni se modifica un usuario de otro negocio.
 */

const publicUserFields = {
  id: true,
  name: true,
  email: true,
  role: true,
  active: true,
  lastLoginAt: true,
  createdAt: true,
} as const;

export type BusinessUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
};

export async function listBusinessUsers(businessId: string): Promise<BusinessUser[]> {
  return prisma.user.findMany({
    where: { businessId },
    select: publicUserFields,
    orderBy: [{ active: "desc" }, { role: "asc" }, { name: "asc" }],
  });
}

export async function findBusinessUser(
  businessId: string,
  userId: string,
  db: DbClient = prisma,
): Promise<BusinessUser | null> {
  return db.user.findFirst({ where: { id: userId, businessId }, select: publicUserFields });
}

export async function emailExists(email: string, db: DbClient = prisma): Promise<boolean> {
  const found = await db.user.findUnique({ where: { email }, select: { id: true } });
  return found !== null;
}

/** Crea el usuario y su credencial (hash de contraseña) dentro de la transacción recibida. */
export async function createBusinessUser(
  db: DbClient,
  businessId: string,
  data: { name: string; email: string; role: Exclude<Role, "SUPERADMIN">; passwordHash: string },
): Promise<BusinessUser> {
  const user = await db.user.create({
    data: {
      name: data.name,
      email: data.email,
      role: data.role,
      businessId,
      emailVerified: true,
    },
    select: publicUserFields,
  });
  await db.account.create({
    data: {
      userId: user.id,
      accountId: user.id,
      providerId: "credential",
      password: data.passwordHash,
    },
  });
  return user;
}

/** Devuelve false si el usuario no existe en ese negocio. */
export async function setBusinessUserActive(
  db: DbClient,
  businessId: string,
  userId: string,
  active: boolean,
): Promise<boolean> {
  const { count } = await db.user.updateMany({
    where: { id: userId, businessId },
    data: { active },
  });
  return count === 1;
}

/** Devuelve false si el usuario no existe en ese negocio. */
export async function setBusinessUserPassword(
  db: DbClient,
  businessId: string,
  userId: string,
  passwordHash: string,
): Promise<boolean> {
  const { count } = await db.account.updateMany({
    where: { userId, providerId: "credential", user: { businessId } },
    data: { password: passwordHash },
  });
  return count === 1;
}
