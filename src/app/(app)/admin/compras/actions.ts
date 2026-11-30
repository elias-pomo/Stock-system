"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { ActionResult } from "@/lib/action-result";
import { toActionError } from "@/server/actions/result";
import { requireSession } from "@/server/auth/session";
import { listProducts } from "@/server/services/catalog";
import { createPurchase, voidPurchase } from "@/server/services/purchasing";

export type ProductOption = {
  id: string;
  name: string;
  barcode: string | null;
  costCents: number;
};

/** Buscador de productos para armar la compra (solo admin: incluye el costo actual). */
export async function searchProductsForPurchase(query: string): Promise<ProductOption[]> {
  const session = await requireSession();
  const result = await listProducts(session, { q: query.slice(0, 100), status: "active" });
  if (!result.withCost) return [];
  return result.items.slice(0, 10).map((product) => ({
    id: product.id,
    name: product.name,
    barcode: product.barcode,
    costCents: product.costCents,
  }));
}

export async function createPurchaseAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  let purchaseId: string;
  try {
    let items: unknown = [];
    try {
      items = JSON.parse(String(formData.get("items") ?? "[]"));
    } catch {
      items = [];
    }
    const purchase = await createPurchase(await requireSession(), {
      supplierId: formData.get("supplierId") ?? "",
      date: formData.get("date") ?? "",
      invoiceNumber: formData.get("invoiceNumber") ?? "",
      items,
    });
    purchaseId = purchase.id;
  } catch (error) {
    return toActionError(error);
  }
  revalidatePath("/admin/compras");
  revalidatePath("/admin/stock");
  revalidatePath("/admin/productos");
  redirect(`/admin/compras/${purchaseId}?creada=1`);
}

export async function voidPurchaseAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const purchaseId = String(formData.get("purchaseId") ?? "");
    await voidPurchase(await requireSession(), {
      purchaseId,
      reason: formData.get("reason") ?? "",
    });
    revalidatePath("/admin/compras");
    revalidatePath(`/admin/compras/${purchaseId}`);
    revalidatePath("/admin/stock");
    return { ok: true, message: "Compra anulada. El stock y los costos se revirtieron." };
  } catch (error) {
    return toActionError(error);
  }
}
