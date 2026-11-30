import { describe, expect, it } from "vitest";

import { ForbiddenError } from "@/server/auth/errors";
import { assertCan, can, canVoidSale } from "@/server/auth/permissions";
import type { AppSession } from "@/server/auth/types";

const hawken: AppSession = { userId: "u-hawken", businessId: null, role: "SUPERADMIN" };
const admin: AppSession = { userId: "u-admin", businessId: "b-1", role: "ADMIN" };
const seller: AppSession = { userId: "u-seller", businessId: "b-1", role: "SELLER" };

describe("can", () => {
  it("solo Hawken administra negocios", () => {
    expect(can(hawken, "business.manage")).toBe(true);
    expect(can(admin, "business.manage")).toBe(false);
    expect(can(seller, "business.manage")).toBe(false);
  });

  it("el admin y Hawken gestionan usuarios; el vendedor no", () => {
    expect(can(hawken, "user.manage")).toBe(true);
    expect(can(admin, "user.manage")).toBe(true);
    expect(can(seller, "user.manage")).toBe(false);
  });

  it("el vendedor nunca ve costos", () => {
    expect(can(seller, "cost.view")).toBe(false);
    expect(can(admin, "cost.view")).toBe(true);
  });

  it("Hawken no vende ni abre cajas", () => {
    expect(can(hawken, "sale.create")).toBe(false);
    expect(can(hawken, "cash.operate")).toBe(false);
    expect(can(seller, "sale.create")).toBe(true);
  });

  it("el vendedor crea clientes pero no edita su límite", () => {
    expect(can(seller, "customer.create")).toBe(true);
    expect(can(seller, "customer.edit")).toBe(false);
  });
});

describe("assertCan", () => {
  it("lanza un error en español si no tiene permiso", () => {
    expect(() => assertCan(seller, "user.manage")).toThrow(ForbiddenError);
    expect(() => assertCan(seller, "user.manage")).toThrow("No tenés permiso");
  });

  it("no hace nada si tiene permiso", () => {
    expect(() => assertCan(admin, "user.manage")).not.toThrow();
  });
});

describe("canVoidSale", () => {
  const ownToday = { businessId: "b-1", sellerId: "u-seller", isFromToday: true };

  it("el vendedor anula sus ventas del día", () => {
    expect(canVoidSale(seller, ownToday)).toBe(true);
  });

  it("el vendedor no anula ventas de otro ni de otro día", () => {
    expect(canVoidSale(seller, { ...ownToday, sellerId: "otro" })).toBe(false);
    expect(canVoidSale(seller, { ...ownToday, isFromToday: false })).toBe(false);
  });

  it("el admin anula cualquiera de su negocio, pero no de otro negocio", () => {
    expect(canVoidSale(admin, { ...ownToday, sellerId: "otro", isFromToday: false })).toBe(true);
    expect(canVoidSale(admin, { ...ownToday, businessId: "b-2" })).toBe(false);
  });

  it("con la caja de la venta cerrada, solo anula el admin", () => {
    expect(canVoidSale(seller, { ...ownToday, cashSessionOpen: false })).toBe(false);
    expect(canVoidSale(admin, { ...ownToday, cashSessionOpen: false })).toBe(true);
  });

  it("Hawken no anula ventas", () => {
    expect(canVoidSale(hawken, ownToday)).toBe(false);
  });
});
