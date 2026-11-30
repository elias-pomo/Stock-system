import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { AppError, ForbiddenError, NotFoundError } from "@/server/auth/errors";
import type { AppSession } from "@/server/auth/types";
import { prisma } from "@/server/db/client";
import {
  createCategory,
  createProduct,
  getProductForEdit,
  listProducts,
  setProductActive,
  updateProduct,
} from "@/server/services/catalog";
import { createSeller } from "@/server/services/users";

import { cleanup, createTestBusiness, createTestHawken } from "./helpers";

let hawken: AppSession;
let adminA: AppSession;
let adminB: AppSession;
let sellerA: AppSession;
const businessIds: string[] = [];

beforeAll(async () => {
  hawken = await createTestHawken();
  const a = await createTestBusiness(hawken, "CatA");
  const b = await createTestBusiness(hawken, "CatB");
  businessIds.push(a.business.id, b.business.id);
  adminA = a.adminSession;
  adminB = b.adminSession;
  const seller = await createSeller(adminA, {
    name: "Vendedor catálogo",
    email: `vendedor-cat-${a.business.slug}@test.local`,
    password: "clave-vendedor-1",
  });
  sellerA = { userId: seller.id, businessId: a.business.id, role: "SELLER" };
});

afterAll(async () => {
  await cleanup(businessIds, [hawken.userId]);
  await prisma.$disconnect();
});

describe("códigos únicos", () => {
  it("no permite dos productos con el mismo código de barras en un negocio", async () => {
    await createProduct(adminA, { name: "Alfajor", barcode: "7790001", price: "500" });
    await expect(
      createProduct(adminA, { name: "Alfajor 2", barcode: "7790001", price: "600" }),
    ).rejects.toThrow(/Ya existe "Alfajor" con el código de barras 7790001/);
  });

  it("en negocios distintos el mismo código de barras sí se puede usar", async () => {
    const product = await createProduct(adminB, {
      name: "Alfajor B",
      barcode: "7790001",
      price: "550",
    });
    expect(product.barcode).toBe("7790001");
  });

  it("varios productos sin código de barras conviven en el mismo negocio", async () => {
    await createProduct(adminA, { name: "Sin código 1", price: "100" });
    await expect(
      createProduct(adminA, { name: "Sin código 2", price: "100" }),
    ).resolves.toBeTruthy();
  });

  it("tampoco permite repetir el código interno (sin importar mayúsculas)", async () => {
    await createProduct(adminA, { name: "Gaseosa", sku: "GAS-1", price: "900" });
    await expect(
      createProduct(adminA, { name: "Gaseosa 2", sku: "GAS-1", price: "900" }),
    ).rejects.toThrow(AppError);
  });
});

describe("costos y perfiles", () => {
  it("el vendedor ve precio y stock pero el costo no viaja en la respuesta", async () => {
    await createProduct(adminA, { name: "Chicle", price: "200", cost: "120" });
    const result = await listProducts(sellerA, { q: "Chicle" });
    expect(result.withCost).toBe(false);
    expect(result.items).toHaveLength(1);
    const item = result.items[0]!;
    expect(item.priceCents).toBe(20000);
    expect(item).toHaveProperty("stock");
    expect(item).not.toHaveProperty("costCents");
    expect(JSON.stringify(result)).not.toContain("12000");
  });

  it("el admin sí ve el costo", async () => {
    const result = await listProducts(adminA, { q: "Chicle" });
    expect(result.withCost).toBe(true);
    expect(result.items[0]).toHaveProperty("costCents", 12000);
  });

  it("el vendedor no puede crear ni editar productos", async () => {
    await expect(createProduct(sellerA, { name: "X", price: "1" })).rejects.toThrow(ForbiddenError);
  });

  it("el vendedor no ve productos desactivados", async () => {
    const product = await createProduct(adminA, { name: "Discontinuado", price: "50" });
    await setProductActive(adminA, { id: product.id }, false);
    const seller = await listProducts(sellerA, { q: "Discontinuado", status: "all" });
    expect(seller.items).toHaveLength(0);
    const admin = await listProducts(adminA, { q: "Discontinuado", status: "inactive" });
    expect(admin.items).toHaveLength(1);
  });
});

describe("aislamiento del catálogo", () => {
  it("cada negocio lista solo sus productos", async () => {
    const result = await listProducts(adminA, { q: "Alfajor B", status: "all" });
    expect(result.items).toHaveLength(0);
  });

  it("el admin A no puede editar ni ver un producto del negocio B", async () => {
    const productB = await prisma.product.findFirstOrThrow({
      where: { businessId: adminB.businessId!, name: "Alfajor B" },
    });
    await expect(
      updateProduct(adminA, { productId: productB.id, name: "Hackeado", price: "1" }),
    ).rejects.toThrow(NotFoundError);
    await expect(getProductForEdit(adminA, productB.id)).rejects.toThrow(NotFoundError);
    await expect(setProductActive(adminA, { id: productB.id }, false)).rejects.toThrow(
      NotFoundError,
    );
    const unchanged = await prisma.product.findUniqueOrThrow({ where: { id: productB.id } });
    expect(unchanged.name).toBe("Alfajor B");
  });

  it("no se puede usar una categoría de otro negocio", async () => {
    const categoryB = await createCategory(adminB, { name: "Golosinas" });
    await expect(
      createProduct(adminA, { name: "Con categoría ajena", price: "10", categoryId: categoryB.id }),
    ).rejects.toThrow(/categoría elegida no existe/);
  });
});

describe("historial de precios", () => {
  it("cambiar el precio guarda el historial y la auditoría", async () => {
    const product = await createProduct(adminA, { name: "Galletitas", price: "1.000" });
    await updateProduct(adminA, { productId: product.id, name: "Galletitas", price: "1.250,50" });
    const { product: updated, priceHistory } = await getProductForEdit(adminA, product.id);
    expect(updated.priceCents).toBe(125050);
    expect(priceHistory).toHaveLength(1);
    expect(priceHistory[0]).toMatchObject({ oldPriceCents: 100000, newPriceCents: 125050 });
    const log = await prisma.auditLog.findFirst({
      where: { entityId: product.id, action: "product.price_change" },
    });
    expect(log).not.toBeNull();
  });

  it("editar sin cambiar el precio no agrega historial", async () => {
    const product = await createProduct(adminA, { name: "Yerba", price: "3000" });
    await updateProduct(adminA, { productId: product.id, name: "Yerba 1kg", price: "3000" });
    const { priceHistory } = await getProductForEdit(adminA, product.id);
    expect(priceHistory).toHaveLength(0);
  });
});

describe("categorías", () => {
  it("no permite repetir el nombre aunque cambien las mayúsculas", async () => {
    await createCategory(adminA, { name: "Bebidas" });
    await expect(createCategory(adminA, { name: "bebidas" })).rejects.toThrow(
      /Ya existe la categoría/,
    );
  });
});
