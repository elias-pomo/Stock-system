import { z } from "zod";

import { moneySchema } from "./catalog";

const reasonSchema = (label: string) =>
  z
    .string()
    .trim()
    .min(3, `Escribí ${label} (al menos 3 letras).`)
    .max(200, `${label[0]?.toUpperCase()}${label.slice(1)} puede tener hasta 200 caracteres.`);

// ─── Caja ────────────────────────────────────────────────────────────────────

export const openCashSchema = z.object({ opening: moneySchema("El monto inicial") });

export const cashMovementSchema = z.object({
  type: z.enum(["IN", "OUT"], { message: "Elegí si es un ingreso o un retiro." }),
  amount: moneySchema("El monto").refine((cents) => cents > 0, "El monto tiene que ser mayor a 0."),
  reason: reasonSchema("el motivo"),
});

export const closeCashSchema = z.object({
  counted: moneySchema("Lo contado"),
  note: z
    .string()
    .trim()
    .max(500, "La nota puede tener hasta 500 caracteres.")
    .optional()
    .transform((value) => value || null),
});

// ─── Venta ───────────────────────────────────────────────────────────────────

const discountSchema = z
  .object({
    type: z.enum(["percent", "amount"]),
    // percent: 0 a 100; amount: centavos
    value: z.number().finite().min(0),
  })
  .refine((d) => d.type !== "percent" || d.value <= 100, "El descuento no puede pasar el 100%.")
  .nullable()
  .optional();

/**
 * Lo que manda la caja al cobrar. A propósito no incluye precios ni totales:
 * el servidor los lee de la base (un precio alterado en el navegador no tiene efecto).
 */
export const registerSaleSchema = z.object({
  clientRequestId: z.uuid("Falta el identificador del cobro. Recargá la página."),
  items: z
    .array(
      z.object({
        productId: z.string().min(1).max(50),
        quantity: z
          .number()
          .int("La cantidad tiene que ser un número entero.")
          .min(1, "La cantidad tiene que ser al menos 1.")
          .max(100_000, "La cantidad es demasiado grande."),
        discount: discountSchema,
      }),
    )
    .min(1, "La venta no tiene productos.")
    .max(500, "Una venta puede tener hasta 500 productos distintos."),
  saleDiscount: discountSchema,
  payments: z
    .array(
      z.object({
        method: z.enum(["CASH", "TRANSFER", "DEBIT", "CREDIT", "QR"], {
          message: "Ese medio de pago no está disponible.",
        }),
        amountCents: z.number().int().min(1),
        receivedCents: z.number().int().min(0).nullable().optional(),
      }),
    )
    .min(1, "Elegí al menos un medio de pago.")
    .max(5, "Una venta puede tener hasta 5 pagos."),
});

export type RegisterSaleInput = z.infer<typeof registerSaleSchema>;

export const voidSaleSchema = z.object({
  saleId: z.string().min(1),
  reason: reasonSchema("el motivo de la anulación"),
});

export const searchSaleProductsSchema = z.object({
  q: z.string().trim().min(1).max(100),
});

export const listSalesSchema = z.object({
  from: z.iso.date().optional().catch(undefined),
  to: z.iso.date().optional().catch(undefined),
  sellerId: z.string().trim().max(50).optional().default(""),
  status: z.enum(["", "COMPLETED", "VOIDED"]).optional().default(""),
  page: z.coerce.number().int().min(1).max(10_000).optional().default(1),
});

export const updateSettingsSchema = z.object({
  allowNegativeStock: z.boolean(),
  maxSellerDiscountPercent: z
    .number({ message: "El tope de descuento tiene que ser un número." })
    .int("El tope de descuento tiene que ser un número entero.")
    .min(0, "El tope de descuento no puede ser negativo.")
    .max(100, "El tope de descuento no puede pasar el 100%."),
  ticketHeader: z.string().trim().max(500, "El encabezado puede tener hasta 500 caracteres."),
  ticketFooter: z.string().trim().max(500, "El pie puede tener hasta 500 caracteres."),
});
