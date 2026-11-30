import "server-only";

import { ForbiddenError } from "@/server/auth/errors";
import type { AppSession, BusinessSession } from "@/server/auth/types";

/** Exige que la sesión pertenezca a un negocio (admin o vendedor). */
export function requireBusiness(session: AppSession): BusinessSession {
  if (session.businessId === null) {
    throw new ForbiddenError("Esta acción es para usuarios de un negocio.");
  }
  return session as BusinessSession;
}
