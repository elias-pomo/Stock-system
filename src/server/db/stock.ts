import "server-only";

import type { AdjustmentReason, Prisma, StockMovementType } from "@/generated/prisma/client";

import type { DbClient } from "./audit";
import { prisma } from "./client";

/**
 * Acceso a datos de stock. Es la única capa que modifica Product.stock, siempre junto con un
 * StockMovement y dentro de la transacción que recibe (regla 3 de CLAUDE.md).
 */

export const MOVEMENTS_PAGE_SIZE = 50;

export async function getDefaultBranchId(db: DbClient, businessId: string): Promise<string> {
  const branch = await db.branch.findFirst({
    where: { businessId, isDefault: true },
    select: { id: true },
  });
  if (!branch) throw new Error(`El negocio ${businessId} no tiene sucursal por defecto.`);
  return branch.id;
}

/**
 * Suma `delta` al stock en una sola consulta atómica y devuelve el stock resultante.
 * Si `allowNegative` es false y el resultado quedaría negativo, no cambia nada y devuelve
 * `{ ok: false }` con el stock actual. Devuelve null si el producto no es de ese negocio.
 */
export async function incrementProductStock(
  db: DbClient,
  businessId: string,
  productId: string,
  delta: number,
  allowNegative: boolean,
): Promise<{ ok: true; stockAfter: number } | { ok: false; stock: number; name: string } | null> {
  const updated = await db.$queryRaw<{ stock: number }[]>`
    UPDATE product
    SET stock = stock + ${delta}, "updatedAt" = now()
    WHERE id = ${productId}
      AND "businessId" = ${businessId}
      AND (${allowNegative} OR stock + ${delta} >= 0)
    RETURNING stock`;
  if (updated[0]) return { ok: true, stockAfter: updated[0].stock };

  const current = await db.product.findFirst({
    where: { id: productId, businessId },
    select: { stock: true, name: true },
  });
  return current ? { ok: false, stock: current.stock, name: current.name } : null;
}

export async function createStockMovement(
  db: DbClient,
  data: {
    businessId: string;
    branchId: string;
    productId: string;
    type: StockMovementType;
    quantity: number;
    stockAfter: number;
    userId: string;
    reason?: AdjustmentReason | null;
    note?: string | null;
    purchaseId?: string | null;
    saleId?: string | null;
  },
) {
  return db.stockMovement.create({ data, select: { id: true } });
}

export async function createStockMovements(
  db: DbClient,
  rows: Prisma.StockMovementCreateManyInput[],
): Promise<number> {
  if (rows.length === 0) return 0;
  const { count } = await db.stockMovement.createMany({ data: rows });
  return count;
}

type MovementFilters = {
  productId: string;
  type: StockMovementType | "";
  from: Date | null;
  to: Date | null;
  page: number;
};

export async function listStockMovements(businessId: string, filters: MovementFilters) {
  const where: Prisma.StockMovementWhereInput = { businessId };
  if (filters.productId) where.productId = filters.productId;
  if (filters.type) where.type = filters.type;
  if (filters.from || filters.to) {
    where.createdAt = {
      ...(filters.from ? { gte: filters.from } : {}),
      ...(filters.to ? { lt: filters.to } : {}),
    };
  }
  const [items, total] = await prisma.$transaction([
    prisma.stockMovement.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (filters.page - 1) * MOVEMENTS_PAGE_SIZE,
      take: MOVEMENTS_PAGE_SIZE,
      select: {
        id: true,
        type: true,
        quantity: true,
        stockAfter: true,
        reason: true,
        note: true,
        createdAt: true,
        purchaseId: true,
        product: { select: { id: true, name: true } },
        user: { select: { name: true } },
      },
    }),
    prisma.stockMovement.count({ where }),
  ]);
  return { items, total };
}

export const ALERTS_LIMIT = 200;

/**
 * Productos activos sin stock, o con stock en el mínimo o debajo (si tienen mínimo cargado).
 * Devuelve hasta ALERTS_LIMIT productos (primero los de menos stock) y el total real.
 */
export async function listStockAlerts(businessId: string) {
  const [items, totals] = await Promise.all([
    prisma.$queryRaw<{ id: string; name: string; stock: number; minStock: number }[]>`
      SELECT id, name, stock, "minStock"
      FROM product
      WHERE "businessId" = ${businessId}
        AND active = true
        AND (stock <= 0 OR ("minStock" > 0 AND stock <= "minStock"))
      ORDER BY stock ASC, name ASC
      LIMIT ${ALERTS_LIMIT}`,
    prisma.$queryRaw<{ total: bigint }[]>`
      SELECT COUNT(*) AS total
      FROM product
      WHERE "businessId" = ${businessId}
        AND active = true
        AND (stock <= 0 OR ("minStock" > 0 AND stock <= "minStock"))`,
  ]);
  return { items, total: Number(totals[0]?.total ?? 0) };
}

/** Productos del negocio cuya suma de movimientos no coincide con su stock (debería ser vacío). */
export async function findStockMismatches(businessId: string) {
  return prisma.$queryRaw<{ id: string; stock: number; movements: bigint }[]>`
    SELECT p.id, p.stock, COALESCE(SUM(m.quantity), 0) AS movements
    FROM product p
    LEFT JOIN stock_movement m ON m."productId" = p.id
    WHERE p."businessId" = ${businessId}
    GROUP BY p.id, p.stock
    HAVING p.stock <> COALESCE(SUM(m.quantity), 0)`;
}
