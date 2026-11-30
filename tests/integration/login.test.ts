import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { auth } from "@/server/auth/auth";
import { MAX_FAILED_LOGINS } from "@/server/auth/login-policy";
import type { AppSession } from "@/server/auth/types";
import { prisma } from "@/server/db/client";
import { setBusinessSuspended } from "@/server/services/businesses";
import { createSeller, setUserActive } from "@/server/services/users";

import { cleanup, createTestBusiness, createTestHawken } from "./helpers";

const PASSWORD = "clave-vendedor-segura";

let hawken: AppSession;
let adminSession: AppSession;
let businessId: string;
const businessIds: string[] = [];

async function signIn(email: string, password: string) {
  return auth.api.signInEmail({
    body: { email, password },
    headers: new Headers({ "x-forwarded-for": "203.0.113.10" }),
  });
}

async function newSeller(label: string) {
  const email = `login-${label}-${Date.now()}@test.local`;
  const seller = await createSeller(adminSession, { name: label, email, password: PASSWORD });
  return { ...seller, email };
}

beforeAll(async () => {
  hawken = await createTestHawken();
  const created = await createTestBusiness(hawken, "Login");
  adminSession = created.adminSession;
  businessId = created.business.id;
  businessIds.push(businessId);
});

afterAll(async () => {
  await cleanup(businessIds, [hawken.userId]);
  await prisma.$disconnect();
});

describe("ingreso", () => {
  it("con la clave correcta ingresa y queda en la auditoría", async () => {
    const seller = await newSeller("ok");
    const result = await signIn(seller.email, PASSWORD);
    expect(result.user.id).toBe(seller.id);
    const log = await prisma.auditLog.findFirst({
      where: { entityId: seller.id, action: "auth.login" },
    });
    expect(log).not.toBeNull();
    const user = await prisma.user.findUnique({ where: { id: seller.id } });
    expect(user?.lastLoginAt).not.toBeNull();
  });

  it(`después de ${MAX_FAILED_LOGINS} intentos fallidos bloquea la cuenta, aun con la clave correcta`, async () => {
    const seller = await newSeller("lock");
    for (let i = 0; i < MAX_FAILED_LOGINS; i++) {
      await expect(signIn(seller.email, "clave-equivocada")).rejects.toThrow();
    }
    await expect(signIn(seller.email, PASSWORD)).rejects.toThrow(/Demasiados intentos fallidos/);
    const user = await prisma.user.findUnique({ where: { id: seller.id } });
    expect(user?.lockedUntil?.getTime()).toBeGreaterThan(Date.now());
    const locked = await prisma.auditLog.findFirst({
      where: { entityId: seller.id, action: "auth.locked" },
    });
    expect(locked).not.toBeNull();
  });

  it("un usuario desactivado no puede ingresar", async () => {
    const seller = await newSeller("inactive");
    await setUserActive(adminSession, { userId: seller.id }, false);
    await expect(signIn(seller.email, PASSWORD)).rejects.toThrow(/desactivado/);
  });

  it("un negocio suspendido no puede ingresar y ve el contacto de Hawken", async () => {
    const seller = await newSeller("suspended");
    await setBusinessSuspended(hawken, { businessId }, true);
    try {
      await expect(signIn(seller.email, PASSWORD)).rejects.toThrow(/suspendido.*Hawken/);
    } finally {
      await setBusinessSuspended(hawken, { businessId }, false);
    }
  });

  it("no existe registro público", async () => {
    await expect(
      auth.api.signUpEmail({
        body: { email: "nuevo@test.local", password: PASSWORD, name: "Nuevo" },
      }),
    ).rejects.toThrow();
    const user = await prisma.user.findUnique({ where: { email: "nuevo@test.local" } });
    expect(user).toBeNull();
  });
});
