"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";
import { toActionError } from "@/server/actions/result";
import { requireSession } from "@/server/auth/session";
import { createSupplier, setSupplierActive, updateSupplier } from "@/server/services/purchasing";

function supplierInput(formData: FormData) {
  return {
    name: formData.get("name") ?? "",
    phone: formData.get("phone") ?? "",
    taxId: formData.get("taxId") ?? "",
    notes: formData.get("notes") ?? "",
  };
}

export async function createSupplierAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const supplier = await createSupplier(await requireSession(), supplierInput(formData));
    revalidatePath("/admin/proveedores");
    return { ok: true, message: `Proveedor "${supplier.name}" creado.` };
  } catch (error) {
    return toActionError(error);
  }
}

export async function updateSupplierAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  try {
    await updateSupplier(await requireSession(), {
      supplierId: formData.get("supplierId"),
      ...supplierInput(formData),
    });
    revalidatePath("/admin/proveedores");
    return { ok: true, message: "Guardado." };
  } catch (error) {
    return toActionError(error);
  }
}

export async function setSupplierActiveAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  try {
    await setSupplierActive(
      await requireSession(),
      { id: formData.get("id") },
      formData.get("active") === "true",
    );
    revalidatePath("/admin/proveedores");
    return { ok: true };
  } catch (error) {
    return toActionError(error);
  }
}
