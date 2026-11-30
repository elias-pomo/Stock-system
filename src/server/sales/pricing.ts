/**
 * Cuenta de una venta, sin base de datos: precios, descuentos, tope del vendedor, pagos y vuelto.
 * El servicio de venta la usa con los precios leídos de la base; nunca con los del navegador.
 * Todo en centavos enteros (regla 6 de CLAUDE.md).
 */
import { formatCents } from "@/lib/money";

export type DiscountInput = { type: "percent" | "amount"; value: number } | null | undefined;

export type PricedLine = {
  productId: string;
  quantity: number;
  unitPriceCents: number;
  discount?: DiscountInput;
};

export type PaymentInput = {
  method: "CASH" | "TRANSFER" | "DEBIT" | "CREDIT" | "QR";
  amountCents: number;
  receivedCents?: number | null;
};

export type ComputedLine = {
  productId: string;
  quantity: number;
  unitPriceCents: number;
  grossCents: number;
  discountCents: number;
  totalCents: number;
};

export type SaleTotals = {
  lines: ComputedLine[];
  /** Suma de los ítems sin ningún descuento. */
  grossCents: number;
  /** Suma de los ítems con su descuento. */
  subtotalCents: number;
  /** Descuento a toda la venta. */
  saleDiscountCents: number;
  /** Descuentos de ítems + descuento a la venta. */
  totalDiscountCents: number;
  totalCents: number;
};

export class PricingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PricingError";
  }
}

/** Descuento en centavos sobre un monto; nunca mayor que el monto. Redondea al centavo. */
export function discountToCents(baseCents: number, discount: DiscountInput): number {
  if (!discount || discount.value <= 0) return 0;
  const cents =
    discount.type === "percent"
      ? Math.round((baseCents * Math.min(discount.value, 100)) / 100)
      : Math.round(discount.value);
  return Math.min(Math.max(cents, 0), baseCents);
}

export function computeSaleTotals(lines: PricedLine[], saleDiscount?: DiscountInput): SaleTotals {
  if (lines.length === 0) throw new PricingError("La venta no tiene productos.");
  const computed = lines.map((line) => {
    if (!Number.isSafeInteger(line.quantity) || line.quantity <= 0) {
      throw new PricingError("La cantidad de cada producto tiene que ser un entero mayor a 0.");
    }
    const grossCents = line.quantity * line.unitPriceCents;
    const discountCents = discountToCents(grossCents, line.discount);
    return {
      productId: line.productId,
      quantity: line.quantity,
      unitPriceCents: line.unitPriceCents,
      grossCents,
      discountCents,
      totalCents: grossCents - discountCents,
    };
  });
  const grossCents = computed.reduce((sum, line) => sum + line.grossCents, 0);
  const subtotalCents = computed.reduce((sum, line) => sum + line.totalCents, 0);
  const saleDiscountCents = discountToCents(subtotalCents, saleDiscount);
  const totalCents = subtotalCents - saleDiscountCents;
  if (!Number.isSafeInteger(totalCents)) throw new PricingError("El total es demasiado grande.");
  return {
    lines: computed,
    grossCents,
    subtotalCents,
    saleDiscountCents,
    totalDiscountCents: grossCents - totalCents,
    totalCents,
  };
}

/** El vendedor no puede descontar más que el tope del negocio, sobre el total sin descuentos. */
export function exceedsDiscountCap(totals: SaleTotals, maxPercent: number): boolean {
  if (totals.totalDiscountCents === 0) return false;
  return totals.totalDiscountCents * 100 > totals.grossCents * maxPercent;
}

export type ComputedPayment = PaymentInput & {
  receivedCents: number | null;
  changeCents: number | null;
};

/**
 * Los pagos tienen que sumar exactamente el total. En efectivo se informa con cuánto paga
 * y se calcula el vuelto. Solo puede haber un pago en efectivo.
 */
export function computePayments(totalCents: number, payments: PaymentInput[]): ComputedPayment[] {
  if (payments.length === 0) throw new PricingError("Elegí al menos un medio de pago.");
  const cashCount = payments.filter((payment) => payment.method === "CASH").length;
  if (cashCount > 1) throw new PricingError("Cargá el efectivo en un solo pago.");

  const result = payments.map((payment) => {
    if (!Number.isSafeInteger(payment.amountCents) || payment.amountCents <= 0) {
      throw new PricingError("Cada pago tiene que tener un monto mayor a 0.");
    }
    if (payment.method !== "CASH") {
      return { ...payment, receivedCents: null, changeCents: null };
    }
    const received = payment.receivedCents ?? payment.amountCents;
    if (!Number.isSafeInteger(received) || received < payment.amountCents) {
      throw new PricingError("Con cuánto paga en efectivo no puede ser menos que el monto.");
    }
    return { ...payment, receivedCents: received, changeCents: received - payment.amountCents };
  });

  const paid = result.reduce((sum, payment) => sum + payment.amountCents, 0);
  if (paid !== totalCents) {
    throw new PricingError(
      paid < totalCents
        ? `Faltan ${formatCents(totalCents - paid)} para cubrir el total de ${formatCents(totalCents)}.`
        : `Los pagos superan el total de ${formatCents(totalCents)} por ${formatCents(paid - totalCents)}.`,
    );
  }
  return result;
}
