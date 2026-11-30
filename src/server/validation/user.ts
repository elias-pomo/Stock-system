import { z } from "zod";

export const passwordSchema = z
  .string()
  .min(8, "La contraseña debe tener al menos 8 caracteres.")
  .max(128, "La contraseña puede tener hasta 128 caracteres.");

export const createSellerSchema = z.object({
  name: z.string().trim().min(2, "Escribí el nombre del vendedor.").max(100),
  email: z.email("El email no es válido.").trim().toLowerCase(),
  password: passwordSchema,
});

export type CreateSellerInput = z.infer<typeof createSellerSchema>;

export const changePasswordSchema = z.object({
  userId: z.string().min(1),
  password: passwordSchema,
});

export const userIdSchema = z.object({ userId: z.string().min(1) });
