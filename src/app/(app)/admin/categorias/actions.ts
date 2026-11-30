"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";
import { toActionError } from "@/server/actions/result";
import { requireSession } from "@/server/auth/session";
import { createCategory, renameCategory, setCategoryActive } from "@/server/services/catalog";

export async function createCategoryAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const category = await createCategory(await requireSession(), {
      name: formData.get("name"),
    });
    revalidatePath("/admin/categorias");
    return { ok: true, message: `Categoría "${category.name}" creada.` };
  } catch (error) {
    return toActionError(error);
  }
}

export async function renameCategoryAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  try {
    await renameCategory(await requireSession(), {
      categoryId: formData.get("categoryId"),
      name: formData.get("name"),
    });
    revalidatePath("/admin/categorias");
    return { ok: true, message: "Guardado." };
  } catch (error) {
    return toActionError(error);
  }
}

export async function setCategoryActiveAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  try {
    await setCategoryActive(
      await requireSession(),
      { id: formData.get("id") },
      formData.get("active") === "true",
    );
    revalidatePath("/admin/categorias");
    return { ok: true };
  } catch (error) {
    return toActionError(error);
  }
}
