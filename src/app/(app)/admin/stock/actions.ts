"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";
import { toActionError } from "@/server/actions/result";
import { requireSession } from "@/server/auth/session";
import { adjustStock } from "@/server/services/stock";

export async function adjustStockAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const direction = formData.get("direction") === "out" ? -1 : 1;
    const amount = Number(formData.get("amount") ?? "");
    const { stockAfter } = await adjustStock(await requireSession(), {
      productId: formData.get("productId"),
      quantity: Number.isFinite(amount) ? direction * amount : NaN,
      reason: formData.get("reason") || undefined,
      note: formData.get("note") ?? "",
    });
    revalidatePath("/admin/stock");
    revalidatePath("/admin/productos");
    return { ok: true, message: `Ajuste guardado. Stock actual: ${stockAfter}.` };
  } catch (error) {
    return toActionError(error);
  }
}
