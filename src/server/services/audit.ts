import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { recordAuditLog, type DbClient } from "@/server/db/audit";

export type AuditEntry = {
  businessId: string | null;
  userId: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
  ip?: string | null;
};

/**
 * Registra una acción sensible. Recibe el cliente de la transacción en curso (si hay)
 * para que el registro se guarde o se descarte junto con el cambio.
 * Nunca guardar contraseñas ni hashes en before/after.
 */
export async function audit(entry: AuditEntry, db?: DbClient): Promise<void> {
  await recordAuditLog(entry, db);
}
