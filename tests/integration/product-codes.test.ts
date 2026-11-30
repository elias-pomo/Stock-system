import writeExcelFile from "write-excel-file/node";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { AppError } from "@/server/auth/errors";
import type { AppSession } from "@/server/auth/types";
import { prisma } from "@/server/db/client";
import { TEMPLATE_COLUMNS } from "@/server/import/product-rows";
import {
  createCategory,
  createProduct,
  getProductHints,
  suggestNextProductCode,
  updateProduct,
} from "@/server/services/catalog";
import { importProducts } from "@/server/services/import-products";

import { cleanup, createTestBusiness, createTestHawken } from "./helpers";

// Código interno automático (00001…99999), avisos en vivo y categoría rápida del formulario.

let hawken: AppSession;
let admin: AppSession;
let otherAdmin: AppSession;
const businessIds: string[] = [];

beforeAll(async () => {
  hawken = await createTestHawken();
  const a = await createTestBusiness(hawken, "CodA");
  const b = await createTestBusiness(hawken, "CodB");
  businessIds.push(a.business.id, b.business.id);
  admin = a.adminSession;
  otherAdmin = b.adminSession;
});

afterAll(async () => {
  await cleanup(businessIds, [hawken.userId]);
  await prisma.$disconnect();
});

async function xlsxFile(rows: (string | number | null)[][]) {
  const header = TEMPLATE_COLUMNS.map((column) => column.header);
  const buffer = await writeExcelFile([header, ...rows]).toBuffer();
  return new File([new Uint8Array(buffer)], "productos.xlsx");
}

describe("código interno automático", () => {
  it("el primer producto recibe 00001 y el siguiente 00002", async () => {
    expect(await suggestNextProductCode(admin)).toBe("00001");
    const first = await createProduct(admin, { name: "Primero", price: "100" });
    const second = await createProduct(admin, { name: "Segundo", price: "100" });
    expect(first.sku).toBe("00001");
    expect(second.sku).toBe("00002");
    expect(await suggestNextProductCode(admin)).toBe("00003");
  });

  it("cada negocio tiene su propia numeración", async () => {
    const product = await createProduct(otherAdmin, { name: "Otro negocio", price: "100" });
    expect(product.sku).toBe("00001");
  });

  it("si el sugerido ya lo tomó otro, usa el siguiente libre", async () => {
    const suggested = await suggestNextProductCode(admin);
    await createProduct(admin, { name: "Se adelantó", price: "100" });
    const late = await createProduct(admin, {
      name: "Llegó tarde",
      price: "100",
      sku: suggested,
      suggestedSku: suggested,
    });
    expect(late.sku).not.toBe(suggested);
    expect(Number(late.sku)).toBe(Number(suggested) + 1);
  });

  it("dos altas al mismo tiempo nunca reciben el mismo código", async () => {
    const created = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        createProduct(admin, { name: `Simultáneo ${i}`, price: "100" }),
      ),
    );
    const codes = created.map((product) => product.sku);
    expect(new Set(codes).size).toBe(5);
  });

  it("respeta un código escrito a mano y sigue después si es de 5 dígitos", async () => {
    const manual = await createProduct(admin, { name: "Manual", price: "100", sku: "00500" });
    expect(manual.sku).toBe("00500");
    const custom = await createProduct(admin, { name: "Propio", price: "100", sku: "GAS-1" });
    expect(custom.sku).toBe("GAS-1");
    const next = await createProduct(admin, { name: "Después del manual", price: "100" });
    expect(next.sku).toBe("00501");
  });

  it("al editar, si se borra el código se asigna el siguiente", async () => {
    const product = await createProduct(admin, { name: "Para editar", price: "100" });
    await updateProduct(admin, { productId: product.id, name: "Para editar", price: "100" });
    const saved = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
    expect(saved.sku).toMatch(/^\d{5}$/);
    expect(saved.sku).not.toBe(product.sku);
  });

  it("la importación completa los códigos vacíos sin chocar con los del archivo", async () => {
    const file = await xlsxFile([
      ["Importado con código", null, "00900", null, 100, null, null, null],
      ["Importado sin código 1", null, null, null, 100, null, null, null],
      ["Importado sin código 2", null, null, null, 100, null, null, null],
    ]);
    const result = await importProducts(admin, file);
    expect(result.imported).toBe(3);
    const rows = await prisma.product.findMany({
      where: { businessId: admin.businessId!, name: { startsWith: "Importado" } },
      orderBy: { name: "asc" },
      select: { name: true, sku: true },
    });
    expect(rows.map((row) => row.sku)).toEqual(["00900", "00901", "00902"]);
  });
});

describe("avisos del formulario", () => {
  it("avisa si el código de barras ya es de otro producto y si el nombre se repite", async () => {
    const product = await createProduct(admin, {
      name: "Galletitas Avisos",
      barcode: "7791234",
      price: "100",
    });
    const hints = await getProductHints(admin, { name: "galletitas avisos", barcode: "7791234" });
    expect(hints).toEqual({ barcodeOwner: "Galletitas Avisos", sameName: "Galletitas Avisos" });

    // Editando el mismo producto no se avisa a sí mismo.
    const own = await getProductHints(admin, {
      name: "Galletitas Avisos",
      barcode: "7791234",
      productId: product.id,
    });
    expect(own).toEqual({ barcodeOwner: null, sameName: null });
  });

  it("no ve productos de otro negocio", async () => {
    const hints = await getProductHints(otherAdmin, { barcode: "7791234" });
    expect(hints.barcodeOwner).toBeNull();
  });
});

describe("categoría rápida", () => {
  it("crea la categoría y rechaza un nombre repetido", async () => {
    const category = await createCategory(admin, { name: "Snacks rápidos" });
    expect(category.name).toBe("Snacks rápidos");
    await expect(createCategory(admin, { name: "Snacks rápidos" })).rejects.toThrow(AppError);
  });
});
