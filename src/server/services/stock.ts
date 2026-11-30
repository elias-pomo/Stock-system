import "server-only";

import type { AdjustmentReason, StockMovementType } from "@/generated/prisma/client";
import { AppError, NotFoundError } from "@/server/auth/errors";
import { startOfDayInTimeZone } from "@/lib/dates";
import { assertCan } from "@/server/auth/permissions";
import type { AppSession } from "@/server/auth/types";
import type { DbClient } from "@/server/db/audit";
import { getBusinessTimezone } from "@/server/db/businesses";
import {
  createStockMovement,
  getDefaultBranchId,
  incrementProductStock,
  listStockAlerts as listAlertRows,
  listStockMovements,
  MOVEMENTS_PAGE_SIZE,
} from "@/server/db/stock";
import { inTransaction } from "@/server/db/transaction";
import { adjustStockSchema, listMovementsSchema } from "@/server/validation/stock";

import { audit } from "./audit";
import { requireBusiness } from "./context";

export class InsufficientStockError extends AppError {
  constructor(message: string) {
    super(message);
    this.name = "InsufficientStockError";
  }
}

/**
 * Único punto que cambia cantidades de stock. Siempre recibe la transacción en curso:
 * actualiza Product.stock y crea el StockMovement juntos (si algo falla, no queda ninguno).
 */
export async function applyStockChange(
  tx: DbClient,
  context: { businessId: string; userId: string; branchId?: string },
  change: {
    productId: string;
    quantity: number; // con signo
    type: StockMovementType;
    reason?: AdjustmentReason | null;
    note?: string | null;
    purchaseId?: string | null;
    saleId?: string | null;
    allowNegative?: boolean;
    /** Mensaje si no alcanza el stock; recibe nombre y stock actual. */
    insufficientMessage?: (name: string, stock: number) => string;
  },
): Promise<{ stockAfter: number }> {
  if (!Number.isSafeInteger(change.quantity) || change.quantity === 0) {
    throw new AppError("La cantidad tiene que ser un número entero distinto de cero.");
  }
  const branchId = context.branchId ?? (await getDefaultBranchId(tx, context.businessId));
  const result = await incrementProductStock(
    tx,
    context.businessId,
    change.productId,
    change.quantity,
    change.allowNegative ?? false,
  );
  if (result === null) throw new NotFoundError("No encontramos ese producto en tu negocio.");
  if (!result.ok) {
    throw new InsufficientStockError(
      change.insufficientMessage?.(result.name, result.stock) ??
        `No hay stock suficiente de ${result.name}: quedan ${result.stock}.`,
    );
  }
  await createStockMovement(tx, {
    businessId: context.businessId,
    branchId,
    productId: change.productId,
    type: change.type,
    quantity: change.quantity,
    stockAfter: result.stockAfter,
    userId: context.userId,
    reason: change.reason ?? null,
    note: change.note ?? null,
    purchaseId: change.purchaseId ?? null,
    saleId: change.saleId ?? null,
  });
  return { stockAfter: result.stockAfter };
}

export const ADJUSTMENT_REASON_LABEL: Record<AdjustmentReason, string> = {
  BREAKAGE: "Rotura",
  EXPIRED: "Vencido",
  THEFT: "Robo o faltante",
  COUNT_DIFFERENCE: "Diferencia de conteo",
  OTHER: "Otro",
};

/** Ajuste manual con motivo obligatorio (y nota obligatoria si el motivo es "Otro"). */
export async function adjustStock(session: AppSession, input: unknown) {
  assertCan(session, "stock.adjust");
  const { businessId, userId } = requireBusiness(session);
  const data = adjustStockSchema.parse(input);

  return inTransaction(async (tx) => {
    const { stockAfter } = await applyStockChange(
      tx,
      { businessId, userId },
      {
        productId: data.productId,
        quantity: data.quantity,
        type: "ADJUSTMENT",
        reason: data.reason,
        note: data.note,
        insufficientMessage: (name, stock) =>
          `El ajuste dejaría el stock de ${name} en negativo: hay ${stock}.`,
      },
    );
    await audit(
      {
        businessId,
        userId,
        action: "stock.adjust",
        entity: "product",
        entityId: data.productId,
        before: { stock: stockAfter - data.quantity },
        after: { stock: stockAfter, quantity: data.quantity, reason: data.reason, note: data.note },
      },
      tx,
    );
    return { stockAfter };
  });
}

export async function listMovements(session: AppSession, input: unknown) {
  assertCan(session, "stock.adjust");
  const { businessId } = requireBusiness(session);
  const filters = listMovementsSchema.parse(input ?? {});
  const timeZone = await getBusinessTimezone(businessId);
  const result = await listStockMovements(businessId, {
    ...filters,
    // Los días se cortan en la zona horaria del negocio; "hasta" incluye todo ese día.
    from: filters.from ? startOfDayInTimeZone(filters.from, timeZone) : null,
    to: filters.to ? startOfDayInTimeZone(filters.to, timeZone, 1) : null,
  });
  return { ...result, page: filters.page, pageSize: MOVEMENTS_PAGE_SIZE, filters };
}

export async function listStockAlerts(session: AppSession) {
  assertCan(session, "stock.view");
  const { businessId } = requireBusiness(session);
  return listAlertRows(businessId);
}
