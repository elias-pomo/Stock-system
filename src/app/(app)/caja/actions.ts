"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { ActionResult } from "@/lib/action-result";
import { toActionError } from "@/server/actions/result";
import { requireSession } from "@/server/auth/session";
import { closeCash, openCash, registerCashMovement } from "@/server/services/cash";
import {
  findProductByCode,
  refreshCartProducts,
  registerSale,
  SaleStockError,
  searchProductsForSale,
  voidSale,
  type SaleTicket,
} from "@/server/services/sales";

export async function openCashAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  try {
    await openCash(await requireSession(), { opening: formData.get("opening") ?? "" });
  } catch (error) {
    return toActionError(error);
  }
  revalidatePath("/caja");
  redirect("/caja");
}

export async function cashMovementAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  try {
    await registerCashMovement(await requireSession(), {
      type: formData.get("type") ?? "",
      amount: formData.get("amount") ?? "",
      reason: formData.get("reason") ?? "",
    });
    revalidatePath("/caja/movimientos");
    return {
      ok: true,
      message: formData.get("type") === "IN" ? "Ingreso registrado." : "Retiro registrado.",
    };
  } catch (error) {
    return toActionError(error);
  }
}

export async function closeCashAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  let cashSessionId: string;
  try {
    const result = await closeCash(await requireSession(), {
      counted: formData.get("counted") ?? "",
      note: formData.get("note") ?? "",
    });
    cashSessionId = result.cashSessionId;
  } catch (error) {
    return toActionError(error);
  }
  revalidatePath("/caja");
  // El resultado del arqueo se muestra en su propia página (se puede volver a consultar).
  redirect(`/caja/cierre/${cashSessionId}`);
}

// ─── Pantalla de venta ───────────────────────────────────────────────────────

export async function findProductByCodeAction(code: string) {
  return findProductByCode(await requireSession(), code);
}

export async function searchProductsAction(q: string) {
  return searchProductsForSale(await requireSession(), { q });
}

export async function refreshCartAction(ids: string[]) {
  return refreshCartProducts(await requireSession(), ids);
}

export type RegisterSaleResult =
  { ok: true; ticket: SaleTicket } | { ok: false; error: string; productId?: string };

export async function registerSaleAction(input: unknown): Promise<RegisterSaleResult> {
  try {
    const ticket = await registerSale(await requireSession(), input);
    revalidatePath("/caja/ventas");
    return { ok: true, ticket };
  } catch (error) {
    if (error instanceof SaleStockError) {
      return { ok: false, error: error.message, productId: error.productId };
    }
    const result = toActionError(error);
    return { ok: false, error: result.ok ? "No pudimos registrar la venta." : result.error };
  }
}

export async function voidSaleAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const saleId = String(formData.get("saleId") ?? "");
  try {
    await voidSale(await requireSession(), { saleId, reason: formData.get("reason") ?? "" });
    revalidatePath(`/ventas/${saleId}`);
    revalidatePath("/caja/ventas");
    revalidatePath("/admin/ventas");
    return { ok: true, message: "Venta anulada. El stock volvió y el efectivo salió de la caja." };
  } catch (error) {
    return toActionError(error);
  }
}
