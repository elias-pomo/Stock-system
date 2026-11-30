import { z } from "zod";

import { parseMoneyToCents } from "@/lib/money";

/** Texto opcional: vacío o solo espacios se guarda como null. */
const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} puede tener hasta ${max} caracteres.`)
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional()
    .transform((value) => value ?? null);

/** Monto en pesos escrito por una persona ("1.234,50") o leído de Excel; se guarda en centavos. */
export const moneySchema = (label: string) =>
  z.union([z.string(), z.number()]).transform((value, ctx) => {
    const cents = parseMoneyToCents(value);
    if (cents === null) {
      ctx.addIssue({
        code: "custom",
        message: `${label} no es un monto válido. Escribilo como 1234,50 (sin letras ni signos negativos).`,
      });
      return z.NEVER;
    }
    return cents;
  });

const quantitySchema = (label: string) =>
  z
    .number({ message: `${label} debe ser un número.` })
    .int(`${label} debe ser un número entero.`)
    .min(0, `${label} no puede ser negativo.`)
    .max(1_000_000, `${label} es demasiado grande.`);

export const categoryNameSchema = z
  .string()
  .trim()
  .min(1, "Escribí el nombre de la categoría.")
  .max(60, "El nombre de la categoría puede tener hasta 60 caracteres.");

export const createCategorySchema = z.object({ name: categoryNameSchema });

export const updateCategorySchema = z.object({
  categoryId: z.string().min(1),
  name: categoryNameSchema,
});

export const setActiveSchema = z.object({ id: z.string().min(1) });

export const productFieldsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "El nombre del producto debe tener al menos 2 letras.")
    .max(150, "El nombre puede tener hasta 150 caracteres."),
  barcode: optionalText(50, "El código de barras"),
  sku: optionalText(50, "El código interno"),
  categoryId: optionalText(50, "La categoría"),
  price: moneySchema("El precio"),
  cost: z
    .union([z.string(), z.number()])
    .optional()
    .transform((value) => (value === undefined || value === "" ? "0" : value))
    .pipe(moneySchema("El costo")),
  minStock: z
    .union([z.string(), z.number()])
    .optional()
    .transform((value) => (value === undefined || value === "" ? 0 : Number(value)))
    .pipe(quantitySchema("El stock mínimo")),
});

export type ProductFields = z.output<typeof productFieldsSchema>;

/** Al crear se puede cargar el stock inicial (genera un movimiento INITIAL). */
export const createProductSchema = productFieldsSchema.extend({
  initialStock: z
    .union([z.string(), z.number()])
    .optional()
    .transform((value) => (value === undefined || value === "" ? 0 : Number(value)))
    .pipe(quantitySchema("El stock inicial")),
  // Código que el formulario propuso. Si llega igual, se asigna el siguiente libre al guardar.
  suggestedSku: optionalText(50, "El código sugerido"),
});

/** Avisos en vivo del formulario de producto (no guardan nada). */
export const productHintsSchema = z.object({
  name: z.string().trim().max(150).optional().default(""),
  barcode: z.string().trim().max(50).optional().default(""),
  productId: z.string().trim().max(50).optional().default(""),
});

export const updateProductSchema = productFieldsSchema.extend({
  productId: z.string().min(1),
});

export const PRODUCT_STATUS = ["active", "inactive", "all"] as const;

export const listProductsSchema = z.object({
  q: z.string().trim().max(100).optional().default(""),
  categoryId: z.string().trim().max(50).optional().default(""),
  status: z.enum(PRODUCT_STATUS).optional().default("active"),
  page: z.coerce.number().int().min(1).max(10_000).optional().default(1),
});

export type ListProductsFilters = z.output<typeof listProductsSchema>;
