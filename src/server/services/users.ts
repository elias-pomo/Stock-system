import "server-only";

import { hashPassword } from "better-auth/crypto";

import { AppError, ForbiddenError, NotFoundError } from "@/server/auth/errors";
import { assertCan } from "@/server/auth/permissions";
import type { AppSession, BusinessSession } from "@/server/auth/types";
import { deleteSessionsOfUser } from "@/server/db/identity";
import { inTransaction } from "@/server/db/transaction";
import {
  createBusinessUser,
  emailExists,
  findBusinessUser,
  listBusinessUsers,
  setBusinessUserActive,
  setBusinessUserPassword,
  type BusinessUser,
} from "@/server/db/users";
import { changePasswordSchema, createSellerSchema, userIdSchema } from "@/server/validation/user";

import { audit } from "./audit";

function requireBusiness(session: AppSession): BusinessSession {
  if (session.businessId === null) {
    throw new ForbiddenError("Esta acción es para usuarios de un negocio.");
  }
  return session as BusinessSession;
}

export async function listUsers(session: AppSession): Promise<BusinessUser[]> {
  assertCan(session, "user.manage");
  const { businessId } = requireBusiness(session);
  return listBusinessUsers(businessId);
}

export async function createSeller(session: AppSession, input: unknown): Promise<BusinessUser> {
  assertCan(session, "user.manage");
  const { businessId, userId } = requireBusiness(session);
  const data = createSellerSchema.parse(input);

  if (await emailExists(data.email)) {
    throw new AppError(`Ya existe un usuario con el email ${data.email}. Usá otro.`);
  }
  const passwordHash = await hashPassword(data.password);

  return inTransaction(async (tx) => {
    const user = await createBusinessUser(tx, businessId, {
      name: data.name,
      email: data.email,
      role: "SELLER",
      passwordHash,
    });
    await audit(
      {
        businessId,
        userId,
        action: "user.create",
        entity: "user",
        entityId: user.id,
        after: { name: user.name, email: user.email, role: user.role },
      },
      tx,
    );
    return user;
  });
}

/** El admin solo gestiona vendedores (y su propia clave). */
async function findManageableSeller(session: BusinessSession, userId: string) {
  const target = await findBusinessUser(session.businessId, userId);
  if (!target) throw new NotFoundError("No encontramos ese usuario en tu negocio.");
  if (target.role !== "SELLER") {
    throw new ForbiddenError("Solo podés gestionar usuarios vendedores.");
  }
  return target;
}

export async function setUserActive(
  session: AppSession,
  input: unknown,
  active: boolean,
): Promise<void> {
  assertCan(session, "user.manage");
  const business = requireBusiness(session);
  const { userId } = userIdSchema.parse(input);
  const target = await findManageableSeller(business, userId);

  await inTransaction(async (tx) => {
    const updated = await setBusinessUserActive(tx, business.businessId, userId, active);
    if (!updated) throw new NotFoundError("No encontramos ese usuario en tu negocio.");
    if (!active) await deleteSessionsOfUser(userId, tx);
    await audit(
      {
        businessId: business.businessId,
        userId: business.userId,
        action: active ? "user.reactivate" : "user.deactivate",
        entity: "user",
        entityId: userId,
        before: { active: target.active },
        after: { active },
      },
      tx,
    );
  });
}

export async function changeUserPassword(session: AppSession, input: unknown): Promise<void> {
  assertCan(session, "user.manage");
  const business = requireBusiness(session);
  const data = changePasswordSchema.parse(input);
  const isSelf = data.userId === business.userId;
  if (!isSelf) await findManageableSeller(business, data.userId);

  const passwordHash = await hashPassword(data.password);
  await inTransaction(async (tx) => {
    const updated = await setBusinessUserPassword(
      tx,
      business.businessId,
      data.userId,
      passwordHash,
    );
    if (!updated) throw new NotFoundError("No encontramos ese usuario en tu negocio.");
    // Cierra las sesiones abiertas del usuario al que se le cambió la clave.
    if (!isSelf) await deleteSessionsOfUser(data.userId, tx);
    await audit(
      {
        businessId: business.businessId,
        userId: business.userId,
        action: "user.password_change",
        entity: "user",
        entityId: data.userId,
      },
      tx,
    );
  });
}
