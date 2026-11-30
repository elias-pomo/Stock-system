import { z } from "zod";

/** Configuración de cada negocio, guardada en Business.settings (JSON). */
export const businessSettingsSchema = z.object({
  allowNegativeStock: z.boolean().default(false),
  maxSellerDiscountPercent: z.number().int().min(0).max(100).default(10),
  ticketHeader: z.string().max(500).default(""),
  ticketFooter: z.string().max(500).default(""),
  /** Cierre de sesión por inactividad. Por defecto 8 horas (un turno). */
  sessionTimeoutMinutes: z
    .number()
    .int()
    .min(5)
    .max(24 * 60)
    .default(480),
});

export type BusinessSettings = z.infer<typeof businessSettingsSchema>;

/** Lee la configuración guardada; si falta un campo o está mal, usa el valor por defecto. */
export function parseBusinessSettings(raw: unknown): BusinessSettings {
  const parsed = businessSettingsSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : businessSettingsSchema.parse({});
}

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const createBusinessSchema = z.object({
  name: z.string().trim().min(2, "El nombre debe tener al menos 2 letras.").max(100),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "El identificador debe tener al menos 2 caracteres.")
    .max(60)
    .regex(slugRegex, "Usá solo letras minúsculas, números y guiones (ej: kiosco-centro)."),
  adminName: z.string().trim().min(2, "Escribí el nombre del administrador.").max(100),
  adminEmail: z.email("El email no es válido.").trim().toLowerCase(),
  adminPassword: z
    .string()
    .min(8, "La contraseña debe tener al menos 8 caracteres.")
    .max(128, "La contraseña puede tener hasta 128 caracteres."),
});

export type CreateBusinessInput = z.infer<typeof createBusinessSchema>;
