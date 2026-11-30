import "server-only";

import { hashPassword } from "better-auth/crypto";

import { AppError, NotFoundError } from "@/server/auth/errors";
import { assertCan } from "@/server/auth/permissions";
import type { AppSession } from "@/server/auth/types";
import {
  createBusinessWithDefaultBranch,
  findBusinessById,
  listAllBusinesses,
  setBusinessStatus,
  slugExists,
  type BusinessSummary,
} from "@/server/db/businesses";
import { deleteSessionsOfBusiness } from "@/server/db/identity";
import { inTransaction } from "@/server/db/transaction";
import { createBusinessUser, emailExists } from "@/server/db/users";
import { businessSettingsSchema, createBusinessSchema } from "@/server/validation/business";
import { z } from "zod";

import { audit } from "./audit";

const businessIdSchema = z.object({ businessId: z.string().min(1) });

export async function listBusinesses(session: AppSession): Promise<BusinessSummary[]> {
  assertCan(session, "business.viewAll");
  return listAllBusinesses();
}

/** Crea el negocio, su sucursal por defecto y su primer admin, todo en una transacción. */
export async function createBusiness(session: AppSession, input: unknown) {
  assertCan(session, "business.manage");
  const data = createBusinessSchema.parse(input);

  if (await slugExists(data.slug)) {
    throw new AppError(`Ya existe un negocio con el identificador "${data.slug}". Elegí otro.`);
  }
  if (await emailExists(data.adminEmail)) {
    throw new AppError(`Ya existe un usuario con el email ${data.adminEmail}. Usá otro.`);
  }
  const passwordHash = await hashPassword(data.adminPassword);

  return inTransaction(async (tx) => {
    const business = await createBusinessWithDefaultBranch(tx, {
      name: data.name,
      slug: data.slug,
      settings: businessSettingsSchema.parse({}),
    });
    const admin = await createBusinessUser(tx, business.id, {
      name: data.adminName,
      email: data.adminEmail,
      role: "ADMIN",
      passwordHash,
    });
    await audit(
      {
        businessId: business.id,
        userId: session.userId,
        action: "business.create",
        entity: "business",
        entityId: business.id,
        after: { name: business.name, slug: business.slug, adminEmail: admin.email },
      },
      tx,
    );
    return { business, admin };
  });
}

export async function setBusinessSuspended(
  session: AppSession,
  input: unknown,
  suspended: boolean,
): Promise<void> {
  assertCan(session, "business.manage");
  const { businessId } = businessIdSchema.parse(input);
  const business = await findBusinessById(businessId);
  if (!business) throw new NotFoundError("No encontramos ese negocio.");

  const status = suspended ? "SUSPENDED" : "ACTIVE";
  await inTransaction(async (tx) => {
    await setBusinessStatus(tx, businessId, status);
    // Al suspender se cierran todas las sesiones abiertas del negocio.
    if (suspended) await deleteSessionsOfBusiness(businessId, tx);
    await audit(
      {
        businessId,
        userId: session.userId,
        action: suspended ? "business.suspend" : "business.reactivate",
        entity: "business",
        entityId: businessId,
        before: { status: business.status },
        after: { status },
      },
      tx,
    );
  });
}
