"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";
import { toActionError } from "@/server/actions/result";
import { requireSession } from "@/server/auth/session";
import { createBusiness, setBusinessSuspended } from "@/server/services/businesses";

export async function createBusinessAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const session = await requireSession();
    const { business, admin } = await createBusiness(session, Object.fromEntries(formData));
    revalidatePath("/plataforma");
    return { ok: true, message: `Listo: se creó "${business.name}" con el admin ${admin.email}.` };
  } catch (error) {
    return toActionError(error);
  }
}

export async function setBusinessSuspendedAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const session = await requireSession();
    const suspend = formData.get("suspend") === "true";
    await setBusinessSuspended(session, { businessId: formData.get("businessId") }, suspend);
    revalidatePath("/plataforma");
    return { ok: true };
  } catch (error) {
    return toActionError(error);
  }
}
