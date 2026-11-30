import "server-only";

import { formatCents } from "@/lib/money";
import { AppError, ForbiddenError, NotFoundError } from "@/server/auth/errors";
import { assertCan, can } from "@/server/auth/permissions";
import type { AppSession } from "@/server/auth/types";
import {
  CASH_SESSIONS_PAGE_SIZE,
  closeCashSessionRow,
  computeCashTotals,
  createCashMovementRow,
  createCashSessionRow,
  findCashSession,
  findOpenCashSession,
  listCashMovements,
  listCashSessions as listCashSessionRows,
  lockCashSessionForClose,
  lockUserCash,
  sumPaymentsByMethod,
} from "@/server/db/cash";
import { getDefaultBranchId } from "@/server/db/stock";
import { inTransaction } from "@/server/db/transaction";
import { cashMovementSchema, closeCashSchema, openCashSchema } from "@/server/validation/sales";

import { audit } from "./audit";
import { requireBusiness } from "./context";

export class NoOpenCashError extends AppError {
  constructor() {
    super("No tenés una caja abierta. Abrí la caja para vender.");
    this.name = "NoOpenCashError";
  }
}

/** Caja abierta del usuario con sus totales, o null si no tiene ninguna. */
export async function getMyCashState(session: AppSession) {
  assertCan(session, "cash.operate");
  const { businessId, userId } = requireBusiness(session);
  const open = await findOpenCashSession(businessId, userId);
  if (!open) return null;
  const totals = await computeCashTotals(businessId, open.id);
  return { ...open, totals: totals! };
}

export async function openCash(session: AppSession, input: unknown) {
  assertCan(session, "cash.operate");
  const { businessId, userId } = requireBusiness(session);
  const { opening } = openCashSchema.parse(input);

  return inTransaction(async (tx) => {
    // Dos clics en "Abrir caja" no abren dos cajas.
    await lockUserCash(tx, userId);
    if (await findOpenCashSession(businessId, userId, tx)) {
      throw new AppError("Ya tenés una caja abierta.");
    }
    const branchId = await getDefaultBranchId(tx, businessId);
    const cash = await createCashSessionRow(tx, {
      businessId,
      branchId,
      userId,
      openingCents: opening,
    });
    await audit(
      {
        businessId,
        userId,
        action: "cash.open",
        entity: "cash_session",
        entityId: cash.id,
        after: { openingCents: opening },
      },
      tx,
    );
    return cash;
  });
}

/** Ingreso o retiro de efectivo que no es una venta. */
export async function registerCashMovement(session: AppSession, input: unknown) {
  assertCan(session, "cash.operate");
  const { businessId, userId } = requireBusiness(session);
  const { type, amount, reason } = cashMovementSchema.parse(input);

  return inTransaction(async (tx) => {
    const open = await findOpenCashSession(businessId, userId, tx);
    if (!open) throw new NoOpenCashError();
    const locked = await lockCashSessionForClose(tx, businessId, open.id);
    if (locked?.status !== "OPEN") throw new NoOpenCashError();
    if (type === "OUT") {
      const totals = await computeCashTotals(businessId, open.id, tx);
      if (totals && amount > totals.expectedCents) {
        throw new AppError(
          `No podés retirar ${formatCents(amount)}: en la caja debería haber ${formatCents(totals.expectedCents)}.`,
        );
      }
    }
    const movement = await createCashMovementRow(tx, {
      businessId,
      cashSessionId: open.id,
      type,
      amountCents: amount,
      reason,
      userId,
    });
    await audit(
      {
        businessId,
        userId,
        action: type === "IN" ? "cash.in" : "cash.out",
        entity: "cash_session",
        entityId: open.id,
        after: { amountCents: amount, reason },
      },
      tx,
    );
    return movement;
  });
}

/**
 * Cierre con arqueo ciego: el usuario informa lo contado y recién después ve lo esperado
 * y la diferencia. Espera a que terminen las ventas en curso de esa caja.
 */
export async function closeCash(session: AppSession, input: unknown) {
  assertCan(session, "cash.operate");
  const { businessId, userId } = requireBusiness(session);
  const { counted, note } = closeCashSchema.parse(input);

  return inTransaction(async (tx) => {
    const open = await findOpenCashSession(businessId, userId, tx);
    if (!open) throw new NoOpenCashError();
    const locked = await lockCashSessionForClose(tx, businessId, open.id);
    if (locked?.status !== "OPEN") throw new NoOpenCashError();
    const totals = await computeCashTotals(businessId, open.id, tx);
    if (!totals) throw new NoOpenCashError();
    await closeCashSessionRow(tx, businessId, open.id, {
      expectedCents: totals.expectedCents,
      countedCents: counted,
      closingNote: note,
    });
    const differenceCents = counted - totals.expectedCents;
    await audit(
      {
        businessId,
        userId,
        action: "cash.close",
        entity: "cash_session",
        entityId: open.id,
        after: { ...totals, countedCents: counted, differenceCents },
      },
      tx,
    );
    return { cashSessionId: open.id, ...totals, countedCents: counted, differenceCents };
  });
}

// ─── Consultas ───────────────────────────────────────────────────────────────

export async function listCashSessions(
  session: AppSession,
  filters: { userId?: string; page?: number },
) {
  assertCan(session, "sale.viewAll");
  const { businessId } = requireBusiness(session);
  const page = Math.max(1, Math.trunc(filters.page ?? 1));
  const result = await listCashSessionRows(businessId, { userId: filters.userId ?? "", page });
  return { ...result, page, pageSize: CASH_SESSIONS_PAGE_SIZE };
}

/** Detalle de una caja. El admin ve cualquiera; el vendedor, solo las suyas. */
export async function getCashSessionDetail(session: AppSession, cashSessionId: string) {
  assertCan(session, "cash.operate");
  const { businessId, userId } = requireBusiness(session);
  const cash = await findCashSession(businessId, cashSessionId);
  if (!cash) throw new NotFoundError("No encontramos esa caja en tu negocio.");
  if (cash.userId !== userId && !can(session, "sale.viewAll")) throw new ForbiddenError();
  const [totals, movements, byMethod] = await Promise.all([
    computeCashTotals(businessId, cashSessionId),
    listCashMovements(businessId, cashSessionId),
    sumPaymentsByMethod(businessId, cashSessionId),
  ]);
  return {
    cash,
    totals: totals!,
    movements,
    byMethod: byMethod.map((row) => ({
      method: row.method,
      amountCents: row._sum.amountCents ?? 0,
    })),
  };
}
