import { describe, expect, it } from "vitest";

import {
  computePayments,
  computeSaleTotals,
  discountToCents,
  exceedsDiscountCap,
  PricingError,
} from "@/server/sales/pricing";

describe("total de la venta", () => {
  it("suma cantidad por precio", () => {
    const totals = computeSaleTotals([
      { productId: "a", quantity: 2, unitPriceCents: 150_00 },
      { productId: "b", quantity: 1, unitPriceCents: 99_50 },
    ]);
    expect(totals.totalCents).toBe(399_50);
    expect(totals.totalDiscountCents).toBe(0);
  });

  it("aplica descuento por ítem en % y en monto, y descuento a la venta", () => {
    const totals = computeSaleTotals(
      [
        {
          productId: "a",
          quantity: 2,
          unitPriceCents: 100_00,
          discount: { type: "percent", value: 10 },
        },
        {
          productId: "b",
          quantity: 1,
          unitPriceCents: 50_00,
          discount: { type: "amount", value: 5_00 },
        },
      ],
      { type: "amount", value: 10_00 },
    );
    expect(totals.lines.map((line) => line.totalCents)).toEqual([180_00, 45_00]);
    expect(totals.subtotalCents).toBe(225_00);
    expect(totals.saleDiscountCents).toBe(10_00);
    expect(totals.totalCents).toBe(215_00);
    expect(totals.totalDiscountCents).toBe(35_00);
  });

  it("un descuento nunca supera el monto ni deja el total negativo", () => {
    expect(discountToCents(10_00, { type: "amount", value: 50_00 })).toBe(10_00);
    expect(discountToCents(10_00, { type: "percent", value: 150 })).toBe(10_00);
    expect(discountToCents(10_00, { type: "percent", value: 33.333 })).toBe(3_33);
  });

  it("rechaza una venta vacía o con cantidades inválidas", () => {
    expect(() => computeSaleTotals([])).toThrow(PricingError);
    expect(() => computeSaleTotals([{ productId: "a", quantity: 0, unitPriceCents: 100 }])).toThrow(
      PricingError,
    );
    expect(() =>
      computeSaleTotals([{ productId: "a", quantity: 1.5, unitPriceCents: 100 }]),
    ).toThrow(PricingError);
  });
});

describe("tope de descuento del vendedor", () => {
  const totals = (percent: number) =>
    computeSaleTotals([{ productId: "a", quantity: 1, unitPriceCents: 1000_00 }], {
      type: "percent",
      value: percent,
    });

  it("permite hasta el tope y rechaza por encima", () => {
    expect(exceedsDiscountCap(totals(10), 10)).toBe(false);
    expect(exceedsDiscountCap(totals(11), 10)).toBe(true);
    expect(exceedsDiscountCap(totals(0), 0)).toBe(false);
    expect(exceedsDiscountCap(totals(1), 0)).toBe(true);
  });
});

describe("pagos y vuelto", () => {
  it("calcula el vuelto en efectivo", () => {
    const [cash] = computePayments(1234_50, [
      { method: "CASH", amountCents: 1234_50, receivedCents: 2000_00 },
    ]);
    expect(cash?.changeCents).toBe(765_50);
  });

  it("combina medios de pago que suman el total", () => {
    const payments = computePayments(1000_00, [
      { method: "DEBIT", amountCents: 600_00 },
      { method: "CASH", amountCents: 400_00, receivedCents: 500_00 },
    ]);
    expect(payments.map((p) => p.changeCents)).toEqual([null, 100_00]);
  });

  it("rechaza pagos que no suman el total", () => {
    expect(() => computePayments(1000_00, [{ method: "QR", amountCents: 900_00 }])).toThrow(
      /Faltan/,
    );
    expect(() => computePayments(1000_00, [{ method: "QR", amountCents: 1100_00 }])).toThrow(
      /superan/,
    );
  });

  it("rechaza efectivo insuficiente o en dos pagos", () => {
    expect(() =>
      computePayments(100_00, [{ method: "CASH", amountCents: 100_00, receivedCents: 50_00 }]),
    ).toThrow(PricingError);
    expect(() =>
      computePayments(100_00, [
        { method: "CASH", amountCents: 50_00 },
        { method: "CASH", amountCents: 50_00 },
      ]),
    ).toThrow(PricingError);
  });
});
