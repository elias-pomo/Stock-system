import "server-only";

import type { Prisma, PrismaClient } from "@/generated/prisma/client";

import { prisma } from "./client";

/** Cliente normal o el de una transacción (`prisma.$transaction(async (tx) => ...)`). */
export type DbClient = PrismaClient | Prisma.TransactionClient;

export async function recordAuditLog(
  entry: {
    businessId: string | null;
    userId: string | null;
    action: string;
    entity: string;
    entityId?: string | null;
    before?: Prisma.InputJsonValue;
    after?: Prisma.InputJsonValue;
    ip?: string | null;
  },
  db: DbClient = prisma,
): Promise<void> {
  await db.auditLog.create({
    data: {
      businessId: entry.businessId,
      userId: entry.userId,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId ?? null,
      before: entry.before,
      after: entry.after,
      ip: entry.ip ?? null,
    },
  });
}
