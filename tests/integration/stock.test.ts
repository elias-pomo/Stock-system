import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ForbiddenError, NotFoundError } from "@/server/auth/errors";
import type { AppSession } from "@/server/auth/types";
import { prisma } from "@/server/db/client";
import { findStockMismatches } from "@/server/db/stock";
import { createProduct } from "@/server/services/catalog";
import {
  createPurchase,
  createSupplier,
  getPurchase,
  voidPurchase,
} from "@/server/services/purchasing";
import { adjustStock, listMovements, listStockAlerts } from "@/server/services/stock";
import { createSeller } from "@/server/services/users";

import { cleanup, createTestBusiness, createTestHawken } from "./helpers";

let hawken: AppSession;
let admin: AppSession;
let adminB: AppSession;
let seller: AppSession;
let supplierId: string;
const businessIds: string[] = [];
const TODAY = new Date().toISOString().slice(0, 10);

async function stockOf(productId: string) {
  const product = await prisma.product.findUniqueOrThrow({ where: { id: productId } });
  return { stock: product.stock, costCents: product.costCents };
}

beforeAll(async () => {
  hawken = await createTestHawken();
  const a = await createTestBusiness(hawken, "StockA");
  const b = await createTestBusiness(hawken, "StockB");
  businessIds.push(a.business.id, b.business.id);
  admin = a.adminSession;
  adminB = b.adminSession;
  const sellerUser = await createSeller(admin, {
    name: "Vendedor stock",
    email: `vendedor-stock-${a.business.slug}@test.local`,
    password: "clave-vendedor-1",
  });
  seller = { userId: sellerUser.id, businessId: a.business.id, role: "SELLER" };
  supplierId = (await createSupplier(admin, { name: "Distribuidora Demo" })).id;
});

afterAll(async () => {
  await cleanup(businessIds, [hawken.userId]);
  await prisma.$disconnect();
});

describe("stock inicial y ajustes", () => {
  it("el alta con stock inicial crea un movimiento INITIAL", async () => {
    const product = await createProduct(admin, { name: "Agua", price: "500", initialStock: "12" });
    expect((await stockOf(product.id)).stock).toBe(12);
    const movements = await prisma.stockMovement.findMany({ where: { productId: product.id } });
    expect(movements).toHaveLength(1);
    expect(movements[0]).toMatchObject({ type: "INITIAL", quantity: 12, stockAfter: 12 });
  });

  it("un ajuste sin motivo se rechaza", async () => {
    const product = await createProduct(admin, { name: "Sin motivo", price: "1" });
    await expect(adjustStock(admin, { productId: product.id, quantity: 5 })).rejects.toThrow(
      /Elegí el motivo/,
    );
    expect((await stockOf(product.id)).stock).toBe(0);
  });

  it('con motivo "Otro" la nota es obligatoria', async () => {
    const product = await createProduct(admin, { name: "Otro", price: "1" });
    await expect(
      adjustStock(admin, { productId: product.id, quantity: 1, reason: "OTHER" }),
    ).rejects.toThrow(/tenés que escribir una nota/);
  });

  it("un ajuste no puede dejar el stock negativo", async () => {
    const product = await createProduct(admin, { name: "Pocos", price: "1", initialStock: "2" });
    await expect(
      adjustStock(admin, { productId: product.id, quantity: -3, reason: "BREAKAGE" }),
    ).rejects.toThrow(/dejaría el stock de Pocos en negativo: hay 2/);
    expect((await stockOf(product.id)).stock).toBe(2);
  });

  it("un ajuste válido mueve el stock y queda auditado", async () => {
    const product = await createProduct(admin, {
      name: "Ajustable",
      price: "1",
      initialStock: "10",
    });
    await adjustStock(admin, { productId: product.id, quantity: -4, reason: "EXPIRED" });
    expect((await stockOf(product.id)).stock).toBe(6);
    const log = await prisma.auditLog.findFirst({
      where: { entityId: product.id, action: "stock.adjust" },
    });
    expect(log).not.toBeNull();
  });

  it("el vendedor no puede ajustar stock", async () => {
    const product = await createProduct(admin, { name: "No tocar", price: "1" });
    await expect(
      adjustStock(seller, { productId: product.id, quantity: 1, reason: "COUNT_DIFFERENCE" }),
    ).rejects.toThrow(ForbiddenError);
  });
});

describe("compras", () => {
  it("una compra confirmada sube el stock y el costo; anulada los revierte", async () => {
    const product = await createProduct(admin, {
      name: "Gaseosa",
      price: "1500",
      cost: "800",
      initialStock: "5",
    });
    const purchase = await createPurchase(admin, {
      supplierId,
      date: TODAY,
      items: [{ productId: product.id, quantity: 10, unitCost: "900" }],
    });
    expect(purchase.totalCents).toBe(900000);
    expect(await stockOf(product.id)).toEqual({ stock: 15, costCents: 90000 });

    await voidPurchase(admin, { purchaseId: purchase.id, reason: "Factura cargada dos veces" });
    expect(await stockOf(product.id)).toEqual({ stock: 5, costCents: 80000 });
    const detail = await getPurchase(admin, purchase.id);
    expect(detail.status).toBe("VOIDED");
    expect(detail.voidReason).toBe("Factura cargada dos veces");
  });

  it("el total lo calcula el servidor con cantidad × costo de cada renglón", async () => {
    const p1 = await createProduct(admin, { name: "Total 1", price: "1" });
    const p2 = await createProduct(admin, { name: "Total 2", price: "1" });
    const purchase = await createPurchase(admin, {
      supplierId,
      date: TODAY,
      totalCents: 1, // se ignora
      items: [
        { productId: p1.id, quantity: 3, unitCost: "100,50" },
        { productId: p2.id, quantity: 2, unitCost: "50" },
      ],
    });
    expect(purchase.totalCents).toBe(3 * 10050 + 2 * 5000);
  });

  it("si ya se vendió parte de lo comprado, la anulación se bloquea", async () => {
    const product = await createProduct(admin, { name: "Vendido", price: "1" });
    const purchase = await createPurchase(admin, {
      supplierId,
      date: TODAY,
      items: [{ productId: product.id, quantity: 10, unitCost: "1" }],
    });
    await adjustStock(admin, { productId: product.id, quantity: -7, reason: "THEFT" });
    await expect(
      voidPurchase(admin, { purchaseId: purchase.id, reason: "Probando bloqueo" }),
    ).rejects.toThrow(/quedan 3 de Vendido y la compra sumó 10/);
    expect((await getPurchase(admin, purchase.id)).status).toBe("CONFIRMED");
    expect((await stockOf(product.id)).stock).toBe(3);
  });

  it("al anular, si hubo una compra más nueva, el costo queda el de la más nueva", async () => {
    const product = await createProduct(admin, { name: "Dos compras", price: "1", cost: "100" });
    const first = await createPurchase(admin, {
      supplierId,
      date: TODAY,
      items: [{ productId: product.id, quantity: 5, unitCost: "200" }],
    });
    await createPurchase(admin, {
      supplierId,
      date: TODAY,
      items: [{ productId: product.id, quantity: 5, unitCost: "300" }],
    });
    await voidPurchase(admin, { purchaseId: first.id, reason: "Anulo la primera" });
    expect(await stockOf(product.id)).toEqual({ stock: 5, costCents: 30000 });
  });

  it("no se puede anular dos veces", async () => {
    const product = await createProduct(admin, { name: "Doble anulación", price: "1" });
    const purchase = await createPurchase(admin, {
      supplierId,
      date: TODAY,
      items: [{ productId: product.id, quantity: 1, unitCost: "1" }],
    });
    await voidPurchase(admin, { purchaseId: purchase.id, reason: "Primera vez" });
    await expect(
      voidPurchase(admin, { purchaseId: purchase.id, reason: "Segunda vez" }),
    ).rejects.toThrow(/ya estaba anulada/);
    expect((await stockOf(product.id)).stock).toBe(0);
  });

  it("dos compras simultáneas del mismo producto no pierden stock", async () => {
    const product = await createProduct(admin, { name: "Concurrente", price: "1" });
    await Promise.all(
      Array.from({ length: 5 }, () =>
        createPurchase(admin, {
          supplierId,
          date: TODAY,
          items: [{ productId: product.id, quantity: 3, unitCost: "10" }],
        }),
      ),
    );
    expect((await stockOf(product.id)).stock).toBe(15);
  });

  it("rechaza productos repetidos y fechas futuras", async () => {
    const product = await createProduct(admin, { name: "Repetido", price: "1" });
    await expect(
      createPurchase(admin, {
        supplierId,
        date: TODAY,
        items: [
          { productId: product.id, quantity: 1, unitCost: "1" },
          { productId: product.id, quantity: 2, unitCost: "1" },
        ],
      }),
    ).rejects.toThrow(/producto repetido/);
    await expect(
      createPurchase(admin, {
        supplierId,
        date: "2999-01-01",
        items: [{ productId: product.id, quantity: 1, unitCost: "1" }],
      }),
    ).rejects.toThrow(/no puede ser futura/);
  });
});

describe("aislamiento", () => {
  it("no se puede comprar, ajustar ni anular con datos de otro negocio", async () => {
    const productB = await createProduct(adminB, { name: "De B", price: "1", initialStock: "5" });
    await expect(
      adjustStock(admin, { productId: productB.id, quantity: -1, reason: "THEFT" }),
    ).rejects.toThrow(NotFoundError);
    await expect(
      createPurchase(admin, {
        supplierId,
        date: TODAY,
        items: [{ productId: productB.id, quantity: 1, unitCost: "1" }],
      }),
    ).rejects.toThrow(/no existe en tu negocio/);
    const supplierB = await createSupplier(adminB, { name: "Proveedor de B" });
    const purchaseB = await createPurchase(adminB, {
      supplierId: supplierB.id,
      date: TODAY,
      items: [{ productId: productB.id, quantity: 1, unitCost: "1" }],
    });
    await expect(
      voidPurchase(admin, { purchaseId: purchaseB.id, reason: "No es mía" }),
    ).rejects.toThrow(NotFoundError);
    await expect(getPurchase(admin, purchaseB.id)).rejects.toThrow(NotFoundError);
    expect((await stockOf(productB.id)).stock).toBe(6);
  });

  it("cada negocio ve solo sus movimientos", async () => {
    const { items } = await listMovements(admin, {});
    const productIds = new Set(items.map((m) => m.product.id));
    const foreign = await prisma.product.findMany({
      where: { businessId: adminB.businessId!, id: { in: [...productIds] } },
    });
    expect(foreign).toHaveLength(0);
  });
});

describe("alertas e invariante", () => {
  it("un producto que cruza el mínimo aparece en las alertas", async () => {
    const product = await createProduct(admin, {
      name: "Con mínimo",
      price: "1",
      minStock: "5",
      initialStock: "6",
    });
    let alerts = await listStockAlerts(admin);
    expect(alerts.items.map((a) => a.id)).not.toContain(product.id);
    const before = alerts.total;
    await adjustStock(admin, { productId: product.id, quantity: -1, reason: "BREAKAGE" });
    alerts = await listStockAlerts(admin);
    expect(alerts.items.find((a) => a.id === product.id)).toMatchObject({ stock: 5, minStock: 5 });
    expect(alerts.total).toBe(before + 1);
  });

  it("para todo producto, la suma de sus movimientos es igual a su stock", async () => {
    expect(await findStockMismatches(admin.businessId!)).toEqual([]);
    expect(await findStockMismatches(adminB.businessId!)).toEqual([]);
  });
});
