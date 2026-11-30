import "server-only";

import { ZodError } from "zod";

import type { ActionResult } from "@/lib/action-result";
import { AppError } from "@/server/auth/errors";

/** Convierte cualquier error en un mensaje en español para mostrar en el formulario. */
export function toActionError(error: unknown): ActionResult {
  if (error instanceof ZodError) {
    return { ok: false, error: error.issues[0]?.message ?? "Revisá los datos ingresados." };
  }
  if (error instanceof AppError) {
    return { ok: false, error: error.message };
  }
  console.error(error);
  return { ok: false, error: "Algo salió mal. Probá de nuevo en unos segundos." };
}
