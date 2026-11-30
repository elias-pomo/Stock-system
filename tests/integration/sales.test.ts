import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { AppError, ForbiddenError } from "@/server/auth/errors";
import type { AppSession } from "@/server/auth/types";
import { prisma } from "@/server/db/client";
import { findStockMismatches } from "@/server/db/stock";
import {
  closeCash,
  getMyCashState,
  NoOpenCashError,
  openCash,
  registerCashMovement,
} from "@/server/services/cash";
import { createProduct } from "@/server/services/catalog";
import { registerSale, voidSale } from "@/server/services/sales";
import { updateMySettings } from "@/server/services/settings";
import { createSeller } from "@/server/services/users";

import { cleanup, createTestBusiness, createTestHawken } from "./helpers";

// Fase 4: caja, ventas y anulaciones contra la base real.

let hawken: AppSession;
let admin: AppSession;
let seller: AppSession;
let seller2: AppSession;
let otherAdmin: AppSession;
let businessId: string;
const businessIds: string[] = [];

async function newSeller(name: string, owner: AppSession, slug: string): Promise<AppSession> {
  const user = await createSeller(owner, {
    name,
    email: `${name.toLowerCase().replace(/\s/g, "-")}-${slug}@test.local`,
    password: "clave-vendedor-1",
  });
  return { userId: user.id, businessId: owner.businessId, role: "SELLER" };
}

async function product(name: string, price: string, stock: number) {
  return createProduct(admin, { name, price, cost: "100", initialStock: String(stock) });
}

function cashSale(productId: string, quantity: number, totalCents: number, extra = {}) {
  return {
    clientRequestId: randomUUID(),
    items: [{ productId, quantity }],
    payments: [{ method: "CASH", amountCents: totalCents, receivedCents: totalCents }],
    ...extra,
  };
}

async function stockOf(productId: string) {
  return (await prisma.product.findUniqueOrThrow({ where: { id: productId } })).stock;
}

beforeAll(async () => {
  hawken = await createTestHawken();
  const a = await createTestBusiness(hawken, "VentaA");
  const b = await createTestBusiness(hawken, "VentaB");
  businessIds.push(a.business.id, b.business.id);
  businessId = a.business.id;
  admin = a.adminSession;
  otherAdmin = b.adminSession;
  seller = await newSeller("Vendedor uno", admin, a.business.slug);
  seller2 = await newSeller("Vendedor dos", admin, a.business.slug);
  await openCash(seller, { opening: "1000" });
  await openCash(seller2, { opening: "0" });
});

afterAll(async () => {
  await cleanup(businessIds, [hawken.userId]);
  await prisma.$disconnect();
});

describe("caja", () => {
  it("no deja abrir dos cajas al mismo usuario", async () => {
    await expect(openCash(seller, { opening: "0" })).rejects.toThrow("Ya tenés una caja abierta.");
  });

  it("sin caja abierta no se puede vender", async () => {
    const p = await product("Sin caja", "100", 5);
    await expect(registerSale(admin, cashSale(p.id, 1, 100_00))).rejects.toThrow(NoOpenCashError);
  });

  it("no deja retirar más efectivo del que hay", async () => {
    await expect(
      registerCashMovement(seller2, { type: "OUT", amount: "50", reason: "Pago a proveedor" }),
    ).rejects.toThrow(AppError);
  });

  it("Hawken no abre cajas", async () => {
    await expect(openCash(hawken, { opening: "0" })).rejects.toThrow(ForbiddenError);
  });
});

describe("registrar una venta", () => {
  it("descuenta stock, copia precio y costo, y numera el ticket", async () => {
    const p = await product("Alfajor", "500", 10);
    const ticket = await registerSale(seller, cashSale(p.id, 3, 1500_00));
    expect(ticket.totalCents).toBe(1500_00);
    expect(ticket.ticketNumber).toBeGreaterThan(0);
    expect(await stockOf(p.id)).toBe(7);
    const item = await prisma.saleItem.findFirstOrThrow({ where: { saleId: ticket.id } });
    expect(item).toMatchObject({ unitPriceCents: 500_00, unitCostCents: 100_00, quantity: 3 });

    // Cambiar el precio después no cambia la venta (regla 7).
    await prisma.product.update({ where: { id: p.id }, data: { priceCents: 999_00 } });
    const again = await prisma.saleItem.findFirstOrThrow({ where: { saleId: ticket.id } });
    expect(again.unitPriceCents).toBe(500_00);
  });

  it("los tickets son correlativos", async () => {
    const p = await product("Correlativo", "100", 10);
    const first = await registerSale(seller, cashSale(p.id, 1, 100_00));
    const second = await registerSale(seller2, cashSale(p.id, 1, 100_00));
    expect(second.ticketNumber).toBe(first.ticketNumber + 1);
  });

  it("dos ventas simultáneas de la última unidad: una sola se confirma", async () => {
    const p = await product("Última unidad", "300", 1);
    const results = await Promise.allSettled([
      registerSale(seller, cashSale(p.id, 1, 300_00)),
      registerSale(seller2, cashSale(p.id, 1, 300_00)),
    ]);
    const ok = results.filter((r) => r.status === "fulfilled");
    const failed = results.filter((r) => r.status === "rejected");
    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(1);
    expect(String((failed[0] as PromiseRejectedResult).reason.message)).toContain(
      "No hay stock suficiente de Última unidad: quedan 0.",
    );
    expect(await stockOf(p.id)).toBe(0);
  });

  it("un doble envío del mismo cobro no genera dos ventas", async () => {
    const p = await product("Doble envío", "200", 10);
    const input = cashSale(p.id, 1, 200_00);
    const [a, b] = await Promise.all([registerSale(seller, input), registerSale(seller, input)]);
    expect(a.id).toBe(b.id);
    const again = await registerSale(seller, input);
    expect(again.id).toBe(a.id);
    expect(await prisma.sale.count({ where: { clientRequestId: input.clientRequestId } })).toBe(1);
    expect(await stockOf(p.id)).toBe(9);
  });

  it("ignora un precio alterado desde el navegador", async () => {
    const p = await product("Precio alterado", "1000", 5);
    const tampered = {
      ...cashSale(p.id, 1, 1_00),
      items: [{ productId: p.id, quantity: 1, unitPriceCents: 1_00, priceCents: 1_00 }],
      totalCents: 1_00,
    };
    await expect(registerSale(seller, tampered)).rejects.toThrow(/Faltan .*1\.000,00/);
    const ticket = await registerSale(seller, {
      ...cashSale(p.id, 1, 1000_00),
      items: [{ productId: p.id, quantity: 1, unitPriceCents: 1_00 }],
    });
    expect(ticket.totalCents).toBe(1000_00);
  });

  it("calcula el vuelto y combina medios de pago", async () => {
    const p = await product("Vuelto", "750", 5);
    const ticket = await registerSale(seller, {
      clientRequestId: randomUUID(),
      items: [{ productId: p.id, quantity: 2 }],
      payments: [
        { method: "DEBIT", amountCents: 500_00 },
        { method: "CASH", amountCents: 1000_00, receivedCents: 2000_00 },
      ],
    });
    const cash = ticket.payments.find((payment) => payment.method === "CASH");
    expect(cash?.changeCents).toBe(1000_00);
  });

  it("el vendedor no puede pasar su tope de descuento; el admin sí", async () => {
    const p = await product("Descuento", "1000", 10);
    await expect(
      registerSale(seller, {
        ...cashSale(p.id, 1, 800_00),
        saleDiscount: { type: "percent", value: 20 },
      }),
    ).rejects.toThrow("supera tu tope del 10%");
    const ok = await registerSale(seller, {
      ...cashSale(p.id, 1, 900_00),
      saleDiscount: { type: "percent", value: 10 },
    });
    expect(ok.totalCents).toBe(900_00);

    await openCash(admin, { opening: "0" });
    const byAdmin = await registerSale(admin, {
      ...cashSale(p.id, 1, 500_00),
      items: [{ productId: p.id, quantity: 1, discount: { type: "percent", value: 50 } }],
    });
    expect(byAdmin.totalCents).toBe(500_00);
  });

  it("si el negocio lo permite, vende sin stock", async () => {
    const p = await product("Sin stock permitido", "100", 0);
    await expect(registerSale(seller, cashSale(p.id, 1, 100_00))).rejects.toThrow(
      "No hay stock suficiente",
    );
    await updateMySettings(admin, {
      allowNegativeStock: true,
      maxSellerDiscountPercent: 10,
      ticketHeader: "",
      ticketFooter: "",
    });
    await registerSale(seller, cashSale(p.id, 1, 100_00));
    expect(await stockOf(p.id)).toBe(-1);
    await updateMySettings(admin, {
      allowNegativeStock: false,
      maxSellerDiscountPercent: 10,
      ticketHeader: "",
      ticketFooter: "",
    });
  });

  it("no vende productos de otro negocio", async () => {
    const foreign = await createProduct(otherAdmin, { name: "Ajeno", price: "100" });
    await expect(registerSale(seller, cashSale(foreign.id, 1, 100_00))).rejects.toThrow(
      "ya no existe",
    );
  });
});

describe("anular una venta", () => {
  it("devuelve el stock, saca el efectivo de la caja y deja registro", async () => {
    const p = await product("Para anular", "400", 5);
    const ticket = await registerSale(seller, cashSale(p.id, 2, 800_00));
    const before = (await getMyCashState(seller))!.totals.expectedCents;
    await voidSale(seller, { saleId: ticket.id, reason: "Se equivocó de producto" });

    expect(await stockOf(p.id)).toBe(5);
    const sale = await prisma.sale.findUniqueOrThrow({ where: { id: ticket.id } });
    expect(sale).toMatchObject({ status: "VOIDED", voidReason: "Se equivocó de producto" });
    expect(sale.voidedById).toBe(seller.userId);
    expect((await getMyCashState(seller))!.totals.expectedCents).toBe(before - 800_00);
    await expect(voidSale(seller, { saleId: ticket.id, reason: "De nuevo" })).rejects.toThrow(
      "ya estaba anulada",
    );
  });

  it("un vendedor no puede anular la venta de otro ni una de otro día", async () => {
    const p = await product("Ajena", "100", 5);
    const ticket = await registerSale(seller2, cashSale(p.id, 1, 100_00));
    await expect(voidSale(seller, { saleId: ticket.id, reason: "No es mía" })).rejects.toThrow(
      ForbiddenError,
    );

    const old = await registerSale(seller, cashSale(p.id, 1, 100_00));
    await prisma.sale.update({
      where: { id: old.id },
      data: { createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000) },
    });
    await expect(voidSale(seller, { saleId: old.id, reason: "Es vieja" })).rejects.toThrow(
      ForbiddenError,
    );
    // El admin sí puede.
    await voidSale(admin, { saleId: old.id, reason: "Anulación del admin" });
  });
});

describe("cierre de caja", () => {
  it("coincide con apertura + efectivo + ingresos − retiros − devoluciones", async () => {
    const cashier = await newSeller("Cajero cierre", admin, `cierre-${randomUUID().slice(0, 6)}`);
    await openCash(cashier, { opening: "1000" });
    const p = await product("Cierre", "500", 20);
    await registerSale(cashier, cashSale(p.id, 2, 1000_00)); // +1000 efectivo
    await registerSale(cashier, {
      clientRequestId: randomUUID(),
      items: [{ productId: p.id, quantity: 1 }],
      payments: [{ method: "TRANSFER", amountCents: 500_00 }], // no suma efectivo
    });
    const voided = await registerSale(cashier, cashSale(p.id, 1, 500_00)); // +500
    await voidSale(cashier, { saleId: voided.id, reason: "Devolución" }); // −500
    await registerCashMovement(cashier, { type: "IN", amount: "200", reason: "Cambio extra" });
    await registerCashMovement(cashier, { type: "OUT", amount: "300", reason: "Pago de flete" });

    const expected = 1000_00 + 1000_00 + 500_00 + 200_00 - 300_00 - 500_00;
    const result = await closeCash(cashier, { counted: "1850", note: "Faltaron 50" });
    expect(result.expectedCents).toBe(expected);
    expect(result.differenceCents).toBe(1850_00 - expected);
    expect(await getMyCashState(cashier)).toBeNull();

    // Con la caja cerrada, el vendedor ya no puede anular; el admin sí, desde su caja.
    const late = await prisma.sale.findFirstOrThrow({
      where: {
        sellerId: cashier.userId,
        status: "COMPLETED",
        payments: { some: { method: "CASH" } },
      },
    });
    await expect(voidSale(cashier, { saleId: late.id, reason: "Tarde" })).rejects.toThrow(
      "solo el administrador",
    );
    await voidSale(admin, { saleId: late.id, reason: "Devolución tardía" });
    const refund = await prisma.cashMovement.findFirstOrThrow({
      where: { saleId: late.id, type: "REFUND" },
      include: { cashSession: true },
    });
    expect(refund.cashSession.userId).toBe(admin.userId);
  });

  it("el stock siempre coincide con la suma de sus movimientos", async () => {
    expect(await findStockMismatches(businessId)).toEqual([]);
  });
});
