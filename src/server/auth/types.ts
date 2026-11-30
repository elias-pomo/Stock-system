export const ROLES = ["SUPERADMIN", "ADMIN", "SELLER"] as const;
export type Role = (typeof ROLES)[number];

/**
 * Contexto de sesión que recibe todo servicio como primer argumento.
 * Se arma solo en el servidor a partir de la cookie: nunca con datos del navegador.
 * `businessId` es nulo únicamente para SUPERADMIN (Hawken).
 */
export type AppSession = {
  userId: string;
  businessId: string | null;
  role: Role;
};

/** Sesión de alguien que pertenece a un negocio (admin o vendedor). */
export type BusinessSession = AppSession & { businessId: string };
