"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { ActionResult } from "@/lib/action-result";
import { toActionError } from "@/server/actions/result";
import { requireSession } from "@/server/auth/session";
import {
  createCategory,
  createProduct,
  getProductHints,
  setProductActive,
  suggestNextProductCode,
  updateProduct,
} from "@/server/services/catalog";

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
    suggestedSku: formData.get("suggestedSku") ?? "",
  };
}

export type CreateProductResult = ActionResult & { nextSku?: string | null };

/**
 * Crea el producto. Con "Crear y cargar otro" devuelve el próximo código sugerido y se queda en
 * el formulario; si no, lleva a la ficha del producto.
 */
export async function createProductAction(formData: FormData): Promise<CreateProductResult> {
  const session = await requireSession().catch(() => null);
  if (!session) return { ok: false, error: "Tu sesión venció. Volvé a ingresar." };
  let product: { id: string; name: string; sku: string | null };
  try {
    product = await createProduct(session, productInput(formData));
  } catch (error) {
    return toActionError(error);
  }
  revalidatePath("/admin/productos");
  if (formData.get("intent") === "another") {
    const nextSku = await suggestNextProductCode(session).catch(() => null);
    return {
      ok: true,
      message: `Se creó "${product.name}" con el código ${product.sku ?? "—"}. Cargá el siguiente.`,
      nextSku,
    };
  }
  redirect(`/admin/productos/${product.id}?creado=1`);
}

export async function updateProductAction(formData: FormData): Promise<ActionResult> {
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

export type ProductHints = { barcodeOwner: string | null; sameName: string | null };

/** Avisos en vivo del formulario (no guarda nada). Si algo falla, no avisa: el guardado valida. */
export async function getProductHintsAction(input: {
  name?: string;
  barcode?: string;
  productId?: string;
}): Promise<ProductHints> {
  try {
    return await getProductHints(await requireSession(), input);
  } catch {
    return { barcodeOwner: null, sameName: null };
  }
}

export type CreateCategoryResult =
  { ok: true; category: { id: string; name: string } } | { ok: false; error: string };

/** Crea una categoría desde el formulario de producto, sin salir de la pantalla. */
export async function createCategoryInlineAction(name: string): Promise<CreateCategoryResult> {
  try {
    const category = await createCategory(await requireSession(), { name });
    revalidatePath("/admin/categorias");
    return { ok: true, category: { id: category.id, name: category.name } };
  } catch (error) {
    const result = toActionError(error);
    return { ok: false, error: result.ok ? "No pudimos crear la categoría." : result.error };
  }
}
