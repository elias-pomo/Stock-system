import { z } from "zod";

export const ADJUSTMENT_REASONS = [
  "BREAKAGE",
  "EXPIRED",
  "THEFT",
  "COUNT_DIFFERENCE",
  "OTHER",
] as const;

export const MOVEMENT_TYPES = [
  "INITIAL",
  "PURCHASE",
  "PURCHASE_VOID",
  "SALE",
  "SALE_VOID",
  "ADJUSTMENT",
] as const;

export const adjustStockSchema = z
  .object({
    productId: z.string().min(1, "Elegí un producto."),
    quantity: z.coerce
      .number({ message: "La cantidad debe ser un número." })
      .int("La cantidad debe ser un número entero.")
      .refine((value) => value !== 0, "La cantidad no puede ser 0.")
      .refine((value) => Math.abs(value) <= 1_000_000, "La cantidad es demasiado grande."),
    reason: z.enum(ADJUSTMENT_REASONS, { message: "Elegí el motivo del ajuste." }),
    note: z
      .string()
      .trim()
      .max(300, "La nota puede tener hasta 300 caracteres.")
      .optional()
      .transform((value) => (value ? value : null)),
  })
  .refine((data) => data.reason !== "OTHER" || data.note !== null, {
    message: 'Con el motivo "Otro" tenés que escribir una nota que explique el ajuste.',
    path: ["note"],
  });

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional()
  .or(z.literal(""));

export const listMovementsSchema = z
  .object({
    productId: z.string().trim().max(50).optional().default(""),
    type: z.enum(MOVEMENT_TYPES).or(z.literal("")).optional().default(""),
    from: dateString,
    to: dateString,
    page: z.coerce.number().int().min(1).max(10_000).optional().default(1),
  })
  .transform((data) => ({
    productId: data.productId,
    type: data.type,
    from: data.from ?? "",
    to: data.to ?? "",
    page: data.page,
  }));
