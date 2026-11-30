import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { deleteSessionById, findSessionUser } from "@/server/db/identity";
import { parseBusinessSettings } from "@/server/validation/business";

import { auth } from "./auth";
import { UnauthorizedError } from "./errors";
import { isSessionIdle } from "./login-policy";
import type { AppSession, BusinessSession, Role } from "./types";

const SUPERADMIN_TIMEOUT_MINUTES = 480;

export type SessionUser = AppSession & {
  name: string;
  email: string;
  businessName: string | null;
};

export type SessionState =
  { status: "anonymous" } | { status: "suspended" } | { status: "active"; user: SessionUser };

/**
 * Lee la sesión de la cookie y la valida contra la base en cada pedido:
 * usuario activo, negocio no suspendido e inactividad dentro del límite del negocio.
 * `cache` evita repetir la consulta dentro del mismo pedido.
 */
export const getSessionState = cache(async (): Promise<SessionState> => {
  const requestHeaders = await headers();
  const result = await auth.api.getSession({ headers: requestHeaders });
  if (!result) return { status: "anonymous" };

  const user = await findSessionUser(result.user.id);
  if (!user || !user.active) {
    await deleteSessionById(result.session.id);
    return { status: "anonymous" };
  }
  if (user.business?.status === "SUSPENDED") {
    return { status: "suspended" };
  }

  const timeout = user.business
    ? parseBusinessSettings(user.business.settings).sessionTimeoutMinutes
    : SUPERADMIN_TIMEOUT_MINUTES;
  if (isSessionIdle(result.session.updatedAt, timeout, new Date())) {
    await deleteSessionById(result.session.id);
    return { status: "anonymous" };
  }

  return {
    status: "active",
    user: {
      userId: user.id,
      businessId: user.businessId,
      role: user.role,
      name: user.name,
      email: user.email,
      businessName: user.business?.name ?? null,
    },
  };
});

/** Para páginas: redirige a ingreso, a negocio suspendido o a "sin permiso" según corresponda. */
export async function requirePageUser(roles?: readonly Role[]): Promise<SessionUser> {
  const state = await getSessionState();
  if (state.status === "anonymous") redirect("/login");
  if (state.status === "suspended") redirect("/suspendido");
  if (roles && !roles.includes(state.user.role)) redirect("/sin-permiso");
  return state.user;
}

/** Para acciones del servidor: lanza un error en vez de redirigir. */
export async function requireSession(): Promise<AppSession> {
  const state = await getSessionState();
  if (state.status !== "active") throw new UnauthorizedError();
  const { userId, businessId, role } = state.user;
  return { userId, businessId, role };
}

export function isBusinessSession(session: AppSession): session is BusinessSession {
  return session.businessId !== null;
}
