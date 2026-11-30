"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { ActionResult } from "@/lib/action-result";
import { toActionError } from "@/server/actions/result";
import { requireSession } from "@/server/auth/session";
import { createProduct, setProductActive, updateProduct } from "@/server/services/catalog";

function productInput(formData: FormData) {
  return {
    name: formData.get("name") ?? "",
    barcode: formData.get("barcode") ?? "",
    sku: formData.get("sku") ?? "",
    categoryId: formData.get("categoryId") ?? "",
    price: formData.get("price") ?? "",
    cost: formData.get("cost") ?? "",
    minStock: formData.get("minStock") ?? "",
    initialStock: formData.get("initialStock") ?? "",
  };
}

export async function createProductAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  let productId: string;
  try {
    const product = await createProduct(await requireSession(), productInput(formData));
    productId = product.id;
  } catch (error) {
    return toActionError(error);
  }
  revalidatePath("/admin/productos");
  redirect(`/admin/productos/${productId}?creado=1`);
}

export async function updateProductAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const productId = String(formData.get("productId") ?? "");
    await updateProduct(await requireSession(), { productId, ...productInput(formData) });
    revalidatePath("/admin/productos");
    revalidatePath(`/admin/productos/${productId}`);
    return { ok: true, message: "Cambios guardados." };
  } catch (error) {
    return toActionError(error);
  }
}

export async function setProductActiveAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const id = String(formData.get("id") ?? "");
    await setProductActive(await requireSession(), { id }, formData.get("active") === "true");
    revalidatePath("/admin/productos");
    revalidatePath(`/admin/productos/${id}`);
    return { ok: true };
  } catch (error) {
    return toActionError(error);
  }
}
