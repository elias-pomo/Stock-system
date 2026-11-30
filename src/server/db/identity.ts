import "server-only";

import { prisma } from "./client";
import type { DbClient } from "./audit";

/**
 * Consultas de identidad: se usan para armar la sesión y en el ingreso,
 * cuando todavía no hay un negocio de sesión con el cual filtrar.
 * No devuelven datos de negocio más allá del estado y la configuración.
 */

export async function findSessionUser(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      businessId: true,
      active: true,
      business: { select: { id: true, name: true, status: true, settings: true } },
    },
  });
}

export async function findUserAccessState(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: { active: true, business: { select: { status: true } } },
  });
}

export async function findLoginUserByEmail(email: string) {
  return prisma.user.findUnique({
    where: { email: email.trim().toLowerCase() },
    select: {
      id: true,
      role: true,
      businessId: true,
      active: true,
      failedLoginCount: true,
      lockedUntil: true,
      business: { select: { status: true } },
    },
  });
}

export async function markLoginSuccess(userId: string, db: DbClient = prisma) {
  await db.user.update({
    where: { id: userId },
    data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() },
  });
}

export async function saveFailedLogin(
  userId: string,
  data: { failedLoginCount: number; lockedUntil: Date | null },
  db: DbClient = prisma,
) {
  await db.user.update({ where: { id: userId }, data });
}

export async function deleteSessionById(sessionId: string) {
  await prisma.session.deleteMany({ where: { id: sessionId } });
}

export async function deleteSessionsOfUser(userId: string, db: DbClient = prisma) {
  await db.session.deleteMany({ where: { userId } });
}

export async function deleteSessionsOfBusiness(businessId: string, db: DbClient = prisma) {
  await db.session.deleteMany({ where: { user: { businessId } } });
}
