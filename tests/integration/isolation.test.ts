import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ForbiddenError, NotFoundError } from "@/server/auth/errors";
import type { AppSession } from "@/server/auth/types";
import { prisma } from "@/server/db/client";
import { listBusinesses, setBusinessSuspended } from "@/server/services/businesses";
import {
  changeUserPassword,
  createSeller,
  listUsers,
  setUserActive,
} from "@/server/services/users";

import { cleanup, createTestBusiness, createTestHawken } from "./helpers";

// Aislamiento entre negocios: un usuario del negocio A no lee ni modifica nada del negocio B.

let hawken: AppSession;
let adminA: AppSession;
let adminB: AppSession;
let sellerA: AppSession;
let sellerBId: string;
const businessIds: string[] = [];

beforeAll(async () => {
  hawken = await createTestHawken();
  const a = await createTestBusiness(hawken, "A");
  const b = await createTestBusiness(hawken, "B");
  businessIds.push(a.business.id, b.business.id);
  adminA = a.adminSession;
  adminB = b.adminSession;

  const sellerOfA = await createSeller(adminA, {
    name: "Vendedor A",
    email: `vendedor-a-${a.business.slug}@test.local`,
    password: "clave-vendedor-1",
  });
  sellerA = { userId: sellerOfA.id, businessId: a.business.id, role: "SELLER" };

  const sellerOfB = await createSeller(adminB, {
    name: "Vendedor B",
    email: `vendedor-b-${b.business.slug}@test.local`,
    password: "clave-vendedor-2",
  });
  sellerBId = sellerOfB.id;
});

afterAll(async () => {
  await cleanup(businessIds, [hawken.userId]);
  await prisma.$disconnect();
});

describe("usuarios", () => {
  it("cada admin lista solo los usuarios de su negocio", async () => {
    const usersA = await listUsers(adminA);
    expect(usersA.map((u) => u.id)).not.toContain(sellerBId);
    expect(usersA.every((u) => u.id !== adminB.userId)).toBe(true);
    expect(usersA.map((u) => u.id)).toContain(sellerA.userId);
  });

  it("el admin A no puede desactivar a un vendedor del negocio B", async () => {
    await expect(setUserActive(adminA, { userId: sellerBId }, false)).rejects.toThrow(
      NotFoundError,
    );
    const sellerB = await prisma.user.findUnique({ where: { id: sellerBId } });
    expect(sellerB?.active).toBe(true);
  });

  it("el admin A no puede cambiar la clave de un vendedor del negocio B", async () => {
    const before = await prisma.account.findFirst({ where: { userId: sellerBId } });
    await expect(
      changeUserPassword(adminA, { userId: sellerBId, password: "otra-clave-123" }),
    ).rejects.toThrow(NotFoundError);
    const after = await prisma.account.findFirst({ where: { userId: sellerBId } });
    expect(after?.password).toBe(before?.password);
  });

  it("los vendedores creados quedan en el negocio de la sesión, no en otro", async () => {
    const created = await prisma.user.findUnique({ where: { id: sellerA.userId } });
    expect(created?.businessId).toBe(adminA.businessId);
  });

  it("un vendedor no puede gestionar usuarios", async () => {
    await expect(listUsers(sellerA)).rejects.toThrow(ForbiddenError);
    await expect(
      createSeller(sellerA, { name: "X", email: "x@test.local", password: "clave-123456" }),
    ).rejects.toThrow(ForbiddenError);
  });

  it("el admin no puede desactivar a otro admin ni a sí mismo", async () => {
    await expect(setUserActive(adminA, { userId: adminA.userId }, false)).rejects.toThrow(
      ForbiddenError,
    );
  });
});

describe("negocios", () => {
  it("solo Hawken lista y suspende negocios", async () => {
    await expect(listBusinesses(adminA)).rejects.toThrow(ForbiddenError);
    await expect(
      setBusinessSuspended(adminA, { businessId: adminB.businessId }, true),
    ).rejects.toThrow(ForbiddenError);
    const list = await listBusinesses(hawken);
    expect(list.map((b) => b.id)).toEqual(expect.arrayContaining(businessIds));
  });

  it("crear un negocio crea su sucursal por defecto y su admin", async () => {
    const branches = await prisma.branch.findMany({ where: { businessId: adminA.businessId! } });
    expect(branches).toHaveLength(1);
    expect(branches[0]?.isDefault).toBe(true);
    const admin = await prisma.user.findUnique({ where: { id: adminA.userId } });
    expect(admin?.role).toBe("ADMIN");
  });

  it("los cambios quedan en la auditoría", async () => {
    const logs = await prisma.auditLog.findMany({ where: { businessId: adminA.businessId } });
    const actions = logs.map((l) => l.action);
    expect(actions).toContain("business.create");
    expect(actions).toContain("user.create");
    expect(logs.some((l) => JSON.stringify(l.after ?? {}).includes("clave"))).toBe(false);
  });
});
