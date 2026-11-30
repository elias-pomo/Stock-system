import "server-only";

import type { CashMovementType, Prisma } from "@/generated/prisma/client";

import type { DbClient } from "./audit";
import { prisma } from "./client";

/** Caja: turnos y movimientos de efectivo. Toda función filtra por el negocio de la sesión. */

/** Bloquea la apertura de caja del usuario hasta que termine la transacción. */
export async function lockUserCash(db: DbClient, userId: string) {
  const key = `cash-open:${userId}`;
  await db.$queryRaw`SELECT 1 FROM (SELECT pg_advisory_xact_lock(hashtext(${key}))) AS locked`;
}

export async function findOpenCashSession(
  businessId: string,
  userId: string,
  db: DbClient = prisma,
) {
  return db.cashSession.findFirst({
    where: { businessId, userId, status: "OPEN" },
    select: { id: true, branchId: true, openedAt: true, openingCents: true },
  });
}

/**
 * Comparte el bloqueo de una caja abierta durante la transacción: una venta en curso no deja
 * que la caja se cierre a la mitad. Devuelve false si la caja no está abierta.
 */
export async function holdOpenCashSession(db: DbClient, businessId: string, cashSessionId: string) {
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT id FROM cash_session
    WHERE id = ${cashSessionId} AND "businessId" = ${businessId} AND status = 'OPEN'
    FOR SHARE`;
  return rows.length === 1;
}

/** Bloquea la caja para cerrarla (espera a que terminen las ventas en curso). */
export async function lockCashSessionForClose(
  db: DbClient,
  businessId: string,
  cashSessionId: string,
) {
  const rows = await db.$queryRaw<{ id: string; openingCents: number; status: string }[]>`
    SELECT id, "openingCents", status FROM cash_session
    WHERE id = ${cashSessionId} AND "businessId" = ${businessId}
    FOR UPDATE`;
  return rows[0] ?? null;
}

export async function createCashSessionRow(
  db: DbClient,
  data: { businessId: string; branchId: string; userId: string; openingCents: number },
) {
  return db.cashSession.create({ data, select: { id: true, openedAt: true, openingCents: true } });
}

export async function createCashMovementRow(
  db: DbClient,
  data: {
    businessId: string;
    cashSessionId: string;
    type: CashMovementType;
    amountCents: number;
    reason: string;
    userId: string;
    saleId?: string | null;
  },
) {
  return db.cashMovement.create({ data, select: { id: true } });
}

export type CashTotals = {
  openingCents: number;
  cashSalesCents: number;
  inCents: number;
  outCents: number;
  refundCents: number;
  expectedCents: number;
};

/**
 * Efectivo que debería haber en la caja: apertura + ventas en efectivo + ingresos − retiros
 * − devoluciones. Las ventas anuladas cuentan como venta y su devolución sale como REFUND.
 */
export async function computeCashTotals(
  businessId: string,
  cashSessionId: string,
  db: DbClient = prisma,
): Promise<CashTotals | null> {
  const session = await db.cashSession.findFirst({
    where: { id: cashSessionId, businessId },
    select: { openingCents: true },
  });
  if (!session) return null;
  // En serie: dentro de una transacción hay una sola conexión y no admite consultas en paralelo.
  const cash = await db.payment.aggregate({
    where: { method: "CASH", sale: { cashSessionId, businessId } },
    _sum: { amountCents: true },
  });
  const movements = await db.cashMovement.groupBy({
    by: ["type"],
    where: { cashSessionId, businessId },
    _sum: { amountCents: true },
  });
  const byType = (type: CashMovementType) =>
    movements.find((m) => m.type === type)?._sum.amountCents ?? 0;
  const cashSalesCents = cash._sum.amountCents ?? 0;
  const inCents = byType("IN");
  const outCents = byType("OUT");
  const refundCents = byType("REFUND");
  return {
    openingCents: session.openingCents,
    cashSalesCents,
    inCents,
    outCents,
    refundCents,
    expectedCents: session.openingCents + cashSalesCents + inCents - outCents - refundCents,
  };
}

export async function closeCashSessionRow(
  db: DbClient,
  businessId: string,
  cashSessionId: string,
  data: { expectedCents: number; countedCents: number; closingNote: string | null },
) {
  const { count } = await db.cashSession.updateMany({
    where: { id: cashSessionId, businessId, status: "OPEN" },
    data: {
      ...data,
      differenceCents: data.countedCents - data.expectedCents,
      status: "CLOSED",
      closedAt: new Date(),
    },
  });
  return count === 1;
}

export async function listCashMovements(businessId: string, cashSessionId: string) {
  return prisma.cashMovement.findMany({
    where: { businessId, cashSessionId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      type: true,
      amountCents: true,
      reason: true,
      createdAt: true,
      saleId: true,
      user: { select: { name: true } },
    },
  });
}

export const CASH_SESSIONS_PAGE_SIZE = 30;

export async function listCashSessions(
  businessId: string,
  filters: { userId: string; page: number },
) {
  const where: Prisma.CashSessionWhereInput = { businessId };
  if (filters.userId) where.userId = filters.userId;
  const [items, total] = await prisma.$transaction([
    prisma.cashSession.findMany({
      where,
      orderBy: { openedAt: "desc" },
      skip: (filters.page - 1) * CASH_SESSIONS_PAGE_SIZE,
      take: CASH_SESSIONS_PAGE_SIZE,
      select: {
        id: true,
        status: true,
        openedAt: true,
        closedAt: true,
        openingCents: true,
        expectedCents: true,
        countedCents: true,
        differenceCents: true,
        user: { select: { name: true } },
        _count: { select: { sales: true } },
      },
    }),
    prisma.cashSession.count({ where }),
  ]);
  return { items, total };
}

export async function findCashSession(businessId: string, cashSessionId: string) {
  return prisma.cashSession.findFirst({
    where: { id: cashSessionId, businessId },
    select: {
      id: true,
      status: true,
      openedAt: true,
      closedAt: true,
      openingCents: true,
      expectedCents: true,
      countedCents: true,
      differenceCents: true,
      closingNote: true,
      userId: true,
      user: { select: { name: true } },
    },
  });
}

/** Total cobrado por medio de pago en una caja (ventas no anuladas). */
export async function sumPaymentsByMethod(businessId: string, cashSessionId: string) {
  return prisma.payment.groupBy({
    by: ["method"],
    where: { sale: { businessId, cashSessionId, status: "COMPLETED" } },
    _sum: { amountCents: true },
  });
}
