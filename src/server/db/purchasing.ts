import "server-only";

import type { DbClient } from "./audit";
import { prisma } from "./client";

/** Proveedores y compras de un negocio. Toda función filtra por el businessId de la sesión. */

export const PURCHASES_PAGE_SIZE = 25;

// ─── Proveedores ─────────────────────────────────────────────────────────────

type SupplierData = {
  name: string;
  phone: string | null;
  taxId: string | null;
  notes: string | null;
};

export async function listSuppliers(businessId: string, options: { includeInactive: boolean }) {
  return prisma.supplier.findMany({
    where: { businessId, ...(options.includeInactive ? {} : { active: true }) },
    orderBy: [{ active: "desc" }, { name: "asc" }],
    select: { id: true, name: true, phone: true, taxId: true, notes: true, active: true },
  });
}

export async function findSupplier(businessId: string, supplierId: string, db: DbClient = prisma) {
  return db.supplier.findFirst({
    where: { id: supplierId, businessId },
    select: { id: true, name: true, active: true },
  });
}

export async function findSupplierByName(businessId: string, name: string) {
  return prisma.supplier.findFirst({
    where: { businessId, name: { equals: name, mode: "insensitive" } },
    select: { id: true },
  });
}

export async function createSupplierRow(db: DbClient, businessId: string, data: SupplierData) {
  return db.supplier.create({ data: { ...data, businessId }, select: { id: true, name: true } });
}

export async function updateSupplierRow(
  db: DbClient,
  businessId: string,
  supplierId: string,
  data: Partial<SupplierData> & { active?: boolean },
): Promise<boolean> {
  const { count } = await db.supplier.updateMany({ where: { id: supplierId, businessId }, data });
  return count === 1;
}

// ─── Compras ─────────────────────────────────────────────────────────────────

/** Bloquea las filas de los productos hasta el fin de la transacción y devuelve su costo actual. */
export async function lockProductsForPurchase(
  db: DbClient,
  businessId: string,
  productIds: string[],
) {
  return db.$queryRaw<{ id: string; name: string; costCents: number; active: boolean }[]>`
    SELECT id, name, "costCents", active
    FROM product
    WHERE "businessId" = ${businessId} AND id = ANY(${productIds})
    ORDER BY id
    FOR UPDATE`;
}

export async function createPurchaseRow(
  db: DbClient,
  data: {
    businessId: string;
    supplierId: string;
    date: Date;
    invoiceNumber: string | null;
    totalCents: number;
    userId: string;
    items: {
      productId: string;
      quantity: number;
      unitCostCents: number;
      previousCostCents: number;
    }[];
  },
) {
  const { items, ...purchase } = data;
  return db.purchase.create({
    data: { ...purchase, items: { create: items } },
    select: { id: true, totalCents: true },
  });
}

export async function setProductCost(
  db: DbClient,
  businessId: string,
  productId: string,
  costCents: number,
) {
  await db.product.updateMany({ where: { id: productId, businessId }, data: { costCents } });
}

export async function findPurchaseForVoid(db: DbClient, businessId: string, purchaseId: string) {
  return db.purchase.findFirst({
    where: { id: purchaseId, businessId },
    select: {
      id: true,
      status: true,
      createdAt: true,
      totalCents: true,
      items: {
        select: {
          productId: true,
          quantity: true,
          unitCostCents: true,
          previousCostCents: true,
          product: { select: { name: true } },
        },
      },
    },
  });
}

/** ¿Hay una compra confirmada más nueva que esta con ese producto? */
export async function hasLaterPurchaseOfProduct(
  db: DbClient,
  businessId: string,
  productId: string,
  after: Date,
  excludePurchaseId: string,
) {
  const found = await db.purchaseItem.findFirst({
    where: {
      productId,
      purchase: {
        businessId,
        status: "CONFIRMED",
        createdAt: { gt: after },
        NOT: { id: excludePurchaseId },
      },
    },
    select: { id: true },
  });
  return found !== null;
}

export async function markPurchaseVoided(
  db: DbClient,
  businessId: string,
  purchaseId: string,
  data: { voidReason: string; voidedById: string },
): Promise<boolean> {
  // Solo pasa de CONFIRMED a VOIDED: si dos personas anulan a la vez, una sola lo logra.
  const { count } = await db.purchase.updateMany({
    where: { id: purchaseId, businessId, status: "CONFIRMED" },
    data: { ...data, status: "VOIDED", voidedAt: new Date() },
  });
  return count === 1;
}

export async function listPurchases(businessId: string, page: number) {
  const where = { businessId };
  const [items, total] = await prisma.$transaction([
    prisma.purchase.findMany({
      where,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * PURCHASES_PAGE_SIZE,
      take: PURCHASES_PAGE_SIZE,
      select: {
        id: true,
        date: true,
        invoiceNumber: true,
        totalCents: true,
        status: true,
        supplier: { select: { name: true } },
        _count: { select: { items: true } },
      },
    }),
    prisma.purchase.count({ where }),
  ]);
  return { items, total };
}

export async function findPurchaseDetail(businessId: string, purchaseId: string) {
  return prisma.purchase.findFirst({
    where: { id: purchaseId, businessId },
    select: {
      id: true,
      date: true,
      invoiceNumber: true,
      totalCents: true,
      status: true,
      voidReason: true,
      voidedAt: true,
      createdAt: true,
      supplier: { select: { name: true } },
      user: { select: { name: true } },
      voidedBy: { select: { name: true } },
      items: {
        select: {
          id: true,
          quantity: true,
          unitCostCents: true,
          product: { select: { id: true, name: true } },
        },
      },
    },
  });
}
