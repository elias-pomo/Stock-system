"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";
import { toActionError } from "@/server/actions/result";
import { requireSession } from "@/server/auth/session";
import { changeUserPassword, createSeller, setUserActive } from "@/server/services/users";

export async function createSellerAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const session = await requireSession();
    const seller = await createSeller(session, Object.fromEntries(formData));
    revalidatePath("/admin/usuarios");
    return { ok: true, message: `Listo: ${seller.name} ya puede ingresar con ${seller.email}.` };
  } catch (error) {
    return toActionError(error);
  }
}

export async function setUserActiveAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const session = await requireSession();
    const active = formData.get("active") === "true";
    await setUserActive(session, { userId: formData.get("userId") }, active);
    revalidatePath("/admin/usuarios");
    return { ok: true };
  } catch (error) {
    return toActionError(error);
  }
}

export async function changePasswordAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const session = await requireSession();
    await changeUserPassword(session, {
      userId: formData.get("userId"),
      password: formData.get("password"),
    });
    return { ok: true, message: "Contraseña actualizada." };
  } catch (error) {
    return toActionError(error);
  }
}
