import { z } from "zod";

import { moneySchema } from "./catalog";

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} puede tener hasta ${max} caracteres.`)
    .optional()
    .transform((value) => (value ? value : null));

export const supplierFieldsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "El nombre del proveedor debe tener al menos 2 letras.")
    .max(100, "El nombre puede tener hasta 100 caracteres."),
  phone: optionalText(40, "El teléfono"),
  taxId: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? value.replace(/[-\s]/g, "") : null))
    .refine((value) => value === null || /^\d{11}$/.test(value), {
      message: "El CUIT debe tener 11 números (podés escribirlo con guiones).",
    }),
  notes: optionalText(500, "Las notas"),
});

export const updateSupplierSchema = supplierFieldsSchema.extend({
  supplierId: z.string().min(1),
});

export const purchaseItemSchema = z.object({
  productId: z.string().min(1, "Elegí un producto en cada renglón."),
  quantity: z.coerce
    .number({ message: "La cantidad debe ser un número." })
    .int("La cantidad debe ser un número entero.")
    .min(1, "La cantidad tiene que ser al menos 1.")
    .max(1_000_000, "La cantidad es demasiado grande."),
  unitCost: moneySchema("El costo unitario"),
});

export const createPurchaseSchema = z.object({
  supplierId: z.string().min(1, "Elegí el proveedor."),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elegí la fecha de la compra."),
  invoiceNumber: optionalText(40, "El número de factura"),
  items: z
    .array(purchaseItemSchema)
    .min(1, "Agregá al menos un producto a la compra.")
    .max(200, "Una compra puede tener hasta 200 renglones.")
    .refine(
      (items) => new Set(items.map((item) => item.productId)).size === items.length,
      "Hay un producto repetido en la compra. Juntá las cantidades en un solo renglón.",
    ),
});

export const voidPurchaseSchema = z.object({
  purchaseId: z.string().min(1),
  reason: z
    .string()
    .trim()
    .min(5, "Escribí el motivo de la anulación (al menos 5 letras).")
    .max(300, "El motivo puede tener hasta 300 caracteres."),
});
