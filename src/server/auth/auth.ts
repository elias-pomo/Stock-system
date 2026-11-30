import "server-only";

import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";

import { HAWKEN_CONTACT } from "@/lib/platform";
import { prisma } from "@/server/db/client";
import {
  findLoginUserByEmail,
  findUserAccessState,
  markLoginSuccess,
  saveFailedLogin,
} from "@/server/db/identity";
import { audit } from "@/server/services/audit";

import { isLocked, minutesLeft, registerFailure } from "./login-policy";

const SIGN_IN_PATH = "/sign-in/email";

export const SUSPENDED_MESSAGE = `El negocio está suspendido. Comunicate con Hawken: ${HAWKEN_CONTACT.email} o WhatsApp ${HAWKEN_CONTACT.whatsapp}.`;
export const INACTIVE_MESSAGE =
  "Tu usuario está desactivado. Pedile al administrador del negocio que lo reactive.";

function readIp(headers: Headers | undefined): string | null {
  const forwarded = headers?.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers?.get("x-real-ip") || null;
}

function readEmail(body: unknown): string | null {
  if (typeof body === "object" && body !== null && "email" in body) {
    const { email } = body as { email: unknown };
    return typeof email === "string" ? email.trim().toLowerCase() : null;
  }
  return null;
}

// En Vercel, los deploys de prueba (preview) tienen URLs propias: se aceptan como origen.
const vercelOrigins = [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL]
  .filter((host): host is string => Boolean(host))
  .map((host) => `https://${host}`);

export const auth = betterAuth({
  appName: "[NOMBRE]",
  // Producción define BETTER_AUTH_URL; en preview se usa la URL del deploy.
  baseURL: process.env.BETTER_AUTH_URL ?? vercelOrigins[0],
  trustedOrigins: vercelOrigins,
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    // Sin registro público: los usuarios los crean Hawken o el admin (src/server/services/users.ts).
    disableSignUp: true,
    autoSignIn: false,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },
  user: {
    additionalFields: {
      role: { type: ["SUPERADMIN", "ADMIN", "SELLER"], required: true, input: false },
      businessId: { type: "string", required: false, input: false },
      active: { type: "boolean", required: true, defaultValue: true, input: false },
    },
  },
  session: {
    // Vencimiento máximo. La inactividad por negocio se controla en getSessionState (session.ts):
    // cada 5 minutos de uso se actualiza updatedAt, que funciona como "última actividad".
    expiresIn: 60 * 60 * 24,
    updateAge: 60 * 5,
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    customRules: {
      // Por IP: además del bloqueo por cuenta (5 intentos → 15 minutos).
      // AUTH_SIGNIN_LIMIT_PER_MINUTE solo se sube en las pruebas automáticas.
      [SIGN_IN_PATH]: { window: 60, max: Number(process.env.AUTH_SIGNIN_LIMIT_PER_MINUTE) || 10 },
    },
  },
  advanced: {
    useSecureCookies: process.env.NODE_ENV === "production",
    defaultCookieAttributes: { httpOnly: true, sameSite: "lax" },
  },
  databaseHooks: {
    session: {
      create: {
        // Corre después de validar la contraseña: recién ahí se informa si el usuario
        // está desactivado o el negocio suspendido (no revela qué emails existen).
        before: async (session) => {
          const user = await findUserAccessState(session.userId);
          if (!user?.active) {
            throw new APIError("FORBIDDEN", { message: INACTIVE_MESSAGE });
          }
          if (user.business?.status === "SUSPENDED") {
            throw new APIError("FORBIDDEN", { message: SUSPENDED_MESSAGE });
          }
        },
      },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== SIGN_IN_PATH) return;
      const email = readEmail(ctx.body);
      if (!email) return;
      const user = await findLoginUserByEmail(email);
      const now = new Date();
      if (user?.lockedUntil && isLocked(user.lockedUntil, now)) {
        const minutes = minutesLeft(user.lockedUntil, now);
        throw new APIError("TOO_MANY_REQUESTS", {
          message: `Demasiados intentos fallidos. Probá de nuevo en ${minutes} ${minutes === 1 ? "minuto" : "minutos"}.`,
        });
      }
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== SIGN_IN_PATH) return;
      const email = readEmail(ctx.body);
      if (!email) return;
      const ip = readIp(ctx.headers);
      const newSession = ctx.context.newSession;

      if (newSession) {
        const { user } = newSession;
        const businessId = (user as { businessId?: string | null }).businessId ?? null;
        await markLoginSuccess(user.id);
        await audit({
          businessId,
          userId: user.id,
          action: "auth.login",
          entity: "user",
          entityId: user.id,
          ip,
        });
        return;
      }

      const user = await findLoginUserByEmail(email);
      if (user && !isLocked(user.lockedUntil, new Date())) {
        const next = registerFailure(user.failedLoginCount, new Date());
        await saveFailedLogin(user.id, next);
        await audit({
          businessId: user.businessId,
          userId: user.id,
          action: next.lockedUntil ? "auth.locked" : "auth.login_failed",
          entity: "user",
          entityId: user.id,
          ip,
        });
      } else if (!user) {
        await audit({
          businessId: null,
          userId: null,
          action: "auth.login_failed",
          entity: "user",
          after: { email },
          ip,
        });
      }
    }),
  },
  plugins: [nextCookies()],
});
