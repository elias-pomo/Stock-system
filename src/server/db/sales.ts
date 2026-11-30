import "server-only";

import type { PaymentMethod, Prisma } from "@/generated/prisma/client";

import type { DbClient } from "./audit";
import { prisma } from "./client";

/** Ventas de un negocio. Toda función filtra por el negocio de la sesión. */

export const SALES_PAGE_SIZE = 30;

/** Productos para la caja: precio y stock, nunca el costo (lo ve también el vendedor). */
const saleProductSelect = {
  id: true,
  name: true,
  barcode: true,
  sku: true,
  priceCents: true,
  stock: true,
} as const;

export type SaleProduct = Prisma.ProductGetPayload<{ select: typeof saleProductSelect }>;

/** Producto activo cuyo código de barras o código interno coincide exacto (lo que manda el lector). */
export async function findSaleProductByCode(businessId: string, code: string) {
  return prisma.product.findFirst({
    where: { businessId, active: true, OR: [{ barcode: code }, { sku: code }] },
    select: saleProductSelect,
  });
}

export async function searchSaleProducts(businessId: string, query: string, limit = 8) {
  return prisma.product.findMany({
    where: {
      businessId,
      active: true,
      OR: [
        { name: { contains: query, mode: "insensitive" } },
        { barcode: { startsWith: query } },
        { sku: { startsWith: query, mode: "insensitive" } },
      ],
    },
    orderBy: { name: "asc" },
    take: limit,
    select: saleProductSelect,
  });
}

export async function findSaleProductsByIds(businessId: string, ids: string[]) {
  if (ids.length === 0) return [];
  return prisma.product.findMany({
    where: { businessId, id: { in: ids } },
    select: { ...saleProductSelect, active: true },
  });
}

/** Precio y costo actuales de los productos de una venta, leídos dentro de la transacción. */
export async function readProductsForSale(db: DbClient, businessId: string, ids: string[]) {
  return db.product.findMany({
    where: { businessId, id: { in: ids } },
    select: { id: true, name: true, priceCents: true, costCents: true, active: true },
  });
}

/** Siguiente número de ticket del negocio (bloquea la fila del negocio hasta el fin de la transacción). */
export async function nextTicketNumber(db: DbClient, businessId: string): Promise<number> {
  const rows = await db.$queryRaw<{ ticketCounter: number }[]>`
    UPDATE business SET "ticketCounter" = "ticketCounter" + 1
    WHERE id = ${businessId}
    RETURNING "ticketCounter"`;
  const value = rows[0]?.ticketCounter;
  if (value === undefined) throw new Error(`No existe el negocio ${businessId}.`);
  return value;
}

export async function findSaleByRequestId(businessId: string, clientRequestId: string) {
  return prisma.sale.findUnique({
    where: { businessId_clientRequestId: { businessId, clientRequestId } },
    select: { id: true },
  });
}

export async function createSaleRow(
  db: DbClient,
  data: {
    businessId: string;
    branchId: string;
    cashSessionId: string;
    sellerId: string;
    ticketNumber: number;
    clientRequestId: string;
    subtotalCents: number;
    discountCents: number;
    totalCents: number;
    items: {
      productId: string;
      productName: string;
      quantity: number;
      unitPriceCents: number;
      unitCostCents: number;
      discountCents: number;
      totalCents: number;
    }[];
    payments: {
      method: PaymentMethod;
      amountCents: number;
      receivedCents: number | null;
      changeCents: number | null;
    }[];
  },
) {
  const { items, payments, ...sale } = data;
  return db.sale.create({
    data: { ...sale, items: { create: items }, payments: { create: payments } },
    select: { id: true, ticketNumber: true, totalCents: true },
  });
}

/** Datos para decidir y hacer una anulación. */
export async function findSaleForVoid(db: DbClient, businessId: string, saleId: string) {
  return db.sale.findFirst({
    where: { id: saleId, businessId },
    select: {
      id: true,
      status: true,
      sellerId: true,
      ticketNumber: true,
      totalCents: true,
      createdAt: true,
      branchId: true,
      cashSession: { select: { id: true, status: true } },
      items: { select: { productId: true, quantity: true } },
      payments: { select: { method: true, amountCents: true } },
    },
  });
}

export async function markSaleVoided(
  db: DbClient,
  businessId: string,
  saleId: string,
  data: { voidedById: string; voidReason: string },
) {
  const { count } = await db.sale.updateMany({
    where: { id: saleId, businessId, status: "COMPLETED" },
    data: { ...data, status: "VOIDED", voidedAt: new Date() },
  });
  return count === 1;
}

const ticketSelect = {
  id: true,
  ticketNumber: true,
  createdAt: true,
  status: true,
  subtotalCents: true,
  discountCents: true,
  totalCents: true,
  voidedAt: true,
  voidReason: true,
  sellerId: true,
  cashSessionId: true,
  seller: { select: { name: true } },
  voidedBy: { select: { name: true } },
  cashSession: { select: { status: true } },
  items: {
    orderBy: { id: "asc" },
    select: {
      id: true,
      productName: true,
      quantity: true,
      unitPriceCents: true,
      discountCents: true,
      totalCents: true,
    },
  },
  payments: {
    orderBy: { id: "asc" },
    select: { method: true, amountCents: true, receivedCents: true, changeCents: true },
  },
} as const;

export type SaleTicketRow = Prisma.SaleGetPayload<{ select: typeof ticketSelect }>;

export async function findSaleTicket(businessId: string, saleId: string) {
  return prisma.sale.findFirst({ where: { id: saleId, businessId }, select: ticketSelect });
}

type SaleFilters = {
  sellerId: string;
  status: "" | "COMPLETED" | "VOIDED";
  from: Date | null;
  to: Date | null;
  page: number;
  pageSize?: number;
};

export async function listSales(businessId: string, filters: SaleFilters) {
  const where: Prisma.SaleWhereInput = { businessId };
  if (filters.sellerId) where.sellerId = filters.sellerId;
  if (filters.status) where.status = filters.status;
  if (filters.from || filters.to) {
    where.createdAt = {
      ...(filters.from ? { gte: filters.from } : {}),
      ...(filters.to ? { lt: filters.to } : {}),
    };
  }
  const [items, total, sums] = await prisma.$transaction([
    prisma.sale.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (filters.page - 1) * (filters.pageSize ?? SALES_PAGE_SIZE),
      take: filters.pageSize ?? SALES_PAGE_SIZE,
      select: {
        id: true,
        ticketNumber: true,
        createdAt: true,
        status: true,
        totalCents: true,
        seller: { select: { name: true } },
        _count: { select: { items: true } },
      },
    }),
    prisma.sale.count({ where }),
    prisma.sale.aggregate({
      where: { ...where, status: "COMPLETED" },
      _sum: { totalCents: true },
      _count: { _all: true },
    }),
  ]);
  return {
    items,
    total,
    completedCount: sums._count._all,
    completedTotalCents: sums._sum.totalCents ?? 0,
  };
}
