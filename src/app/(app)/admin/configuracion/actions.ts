"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";
import { toActionError } from "@/server/actions/result";
import { requireSession } from "@/server/auth/session";
import { updateMySettings } from "@/server/services/settings";

export async function updateSettingsAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  try {
    await updateMySettings(await requireSession(), {
      allowNegativeStock: formData.get("allowNegativeStock") === "on",
      maxSellerDiscountPercent: Number(formData.get("maxSellerDiscountPercent") ?? ""),
      ticketHeader: String(formData.get("ticketHeader") ?? ""),
      ticketFooter: String(formData.get("ticketFooter") ?? ""),
    });
    revalidatePath("/admin/configuracion");
    return { ok: true, message: "Configuración guardada." };
  } catch (error) {
    return toActionError(error);
  }
}
