"use server";

import { revalidatePath } from "next/cache";

import { toActionError } from "@/server/actions/result";
import { requireSession } from "@/server/auth/session";
import {
  importProducts,
  previewProductImport,
  type ImportSummary,
} from "@/server/services/import-products";

export type ImportState =
  | { step: "idle" }
  | { step: "error"; error: string }
  | { step: "preview"; summary: ImportSummary }
  | { step: "done"; imported: number; summary: ImportSummary };

/** Un solo formulario: "preview" valida sin guardar; "confirm" vuelve a validar e importa. */
export async function importAction(_prev: ImportState, formData: FormData): Promise<ImportState> {
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return { step: "error", error: "Elegí un archivo .xlsx para importar." };
  }
  try {
    const session = await requireSession();
    if (formData.get("mode") === "confirm") {
      const result = await importProducts(session, file);
      revalidatePath("/admin/productos");
      revalidatePath("/admin/categorias");
      return { step: "done", imported: result.imported, summary: result };
    }
    return { step: "preview", summary: await previewProductImport(session, file) };
  } catch (error) {
    const result = toActionError(error);
    return { step: "error", error: result.ok ? "Algo salió mal." : result.error };
  }
}
