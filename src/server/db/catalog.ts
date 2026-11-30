import "server-only";

import type { Prisma } from "@/generated/prisma/client";

import type { DbClient } from "./audit";
import { prisma } from "./client";

/**
 * Catálogo de un negocio. Toda función recibe el businessId de la sesión y lo agrega al filtro.
 * El costo solo se selecciona cuando el llamador pide `withCost` (perfil con permiso cost.view):
 * así nunca viaja al navegador de un vendedor.
 */

export const PAGE_SIZE = 25;

// ─── Categorías ──────────────────────────────────────────────────────────────

export type CategoryRow = { id: string; name: string; active: boolean; productCount: number };

export async function listCategories(
  businessId: string,
  options: { includeInactive: boolean },
): Promise<CategoryRow[]> {
  const categories = await prisma.category.findMany({
    where: { businessId, ...(options.includeInactive ? {} : { active: true }) },
    orderBy: [{ active: "desc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      active: true,
      _count: { select: { products: { where: { active: true } } } },
    },
  });
  return categories.map(({ _count, ...category }) => ({
    ...category,
    productCount: _count.products,
  }));
}

export async function findCategoryByName(businessId: string, name: string, db: DbClient = prisma) {
  return db.category.findFirst({
    where: { businessId, name: { equals: name, mode: "insensitive" } },
    select: { id: true, name: true, active: true },
  });
}

export async function findCategory(businessId: string, categoryId: string, db: DbClient = prisma) {
  return db.category.findFirst({
    where: { id: categoryId, businessId },
    select: { id: true, name: true, active: true },
  });
}

export async function createCategoryRow(db: DbClient, businessId: string, name: string) {
  return db.category.create({
    data: { businessId, name },
    select: { id: true, name: true, active: true },
  });
}

/** Devuelve false si la categoría no es de ese negocio. */
export async function updateCategoryRow(
  db: DbClient,
  businessId: string,
  categoryId: string,
  data: { name?: string; active?: boolean },
): Promise<boolean> {
  const { count } = await db.category.updateMany({ where: { id: categoryId, businessId }, data });
  return count === 1;
}

// ─── Productos ───────────────────────────────────────────────────────────────

const baseProductSelect = {
  id: true,
  name: true,
  barcode: true,
  sku: true,
  priceCents: true,
  stock: true,
  minStock: true,
  active: true,
  category: { select: { id: true, name: true } },
} as const satisfies Prisma.ProductSelect;

const productWithCostSelect = {
  ...baseProductSelect,
  costCents: true,
} as const satisfies Prisma.ProductSelect;

export type ProductRow = Prisma.ProductGetPayload<{ select: typeof baseProductSelect }>;
export type ProductWithCostRow = Prisma.ProductGetPayload<{
  select: typeof productWithCostSelect;
}>;

type ProductFilters = {
  q: string;
  categoryId: string;
  status: "active" | "inactive" | "all";
  page: number;
};

function productWhere(businessId: string, filters: ProductFilters): Prisma.ProductWhereInput {
  const where: Prisma.ProductWhereInput = { businessId };
  if (filters.status !== "all") where.active = filters.status === "active";
  if (filters.categoryId) where.categoryId = filters.categoryId;
  if (filters.q) {
    where.OR = [
      { name: { contains: filters.q, mode: "insensitive" } },
      { barcode: { equals: filters.q } },
      { sku: { equals: filters.q, mode: "insensitive" } },
    ];
  }
  return where;
}

export async function listProducts(
  businessId: string,
  filters: ProductFilters,
  options: { withCost: true },
): Promise<{ items: ProductWithCostRow[]; total: number }>;
export async function listProducts(
  businessId: string,
  filters: ProductFilters,
  options: { withCost: false },
): Promise<{ items: ProductRow[]; total: number }>;
export async function listProducts(
  businessId: string,
  filters: ProductFilters,
  options: { withCost: boolean },
) {
  const where = productWhere(businessId, filters);
  const [items, total] = await prisma.$transaction([
    prisma.product.findMany({
      where,
      select: options.withCost ? productWithCostSelect : baseProductSelect,
      orderBy: { name: "asc" },
      skip: (filters.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.product.count({ where }),
  ]);
  return { items, total };
}

export async function findProductWithCost(
  businessId: string,
  productId: string,
  db: DbClient = prisma,
): Promise<ProductWithCostRow | null> {
  return db.product.findFirst({
    where: { id: productId, businessId },
    select: productWithCostSelect,
  });
}

/** Busca otro producto del negocio con el mismo código de barras o código interno. */
export async function findCodeConflict(
  businessId: string,
  codes: { barcode: string | null; sku: string | null },
  excludeProductId?: string,
  db: DbClient = prisma,
) {
  const or: Prisma.ProductWhereInput[] = [];
  if (codes.barcode) or.push({ barcode: codes.barcode });
  if (codes.sku) or.push({ sku: codes.sku });
  if (or.length === 0) return null;
  return db.product.findFirst({
    where: { businessId, OR: or, ...(excludeProductId ? { NOT: { id: excludeProductId } } : {}) },
    select: { id: true, name: true, barcode: true, sku: true },
  });
}

type ProductData = {
  name: string;
  barcode: string | null;
  sku: string | null;
  categoryId: string | null;
  priceCents: number;
  costCents: number;
  minStock: number;
};

export async function createProductRow(db: DbClient, businessId: string, data: ProductData) {
  return db.product.create({ data: { ...data, businessId }, select: productWithCostSelect });
}

/** Devuelve false si el producto no es de ese negocio. */
export async function updateProductRow(
  db: DbClient,
  businessId: string,
  productId: string,
  data: Partial<ProductData> & { active?: boolean },
): Promise<boolean> {
  const { count } = await db.product.updateMany({ where: { id: productId, businessId }, data });
  return count === 1;
}

/**
 * Alta masiva. `stock` solo se usa junto con los movimientos INITIAL que crea el llamador
 * en la misma transacción (ver services/import-products.ts).
 */
export async function createProductRows(
  db: DbClient,
  businessId: string,
  rows: (ProductData & { id?: string; stock?: number })[],
) {
  const { count } = await db.product.createMany({
    data: rows.map((row) => ({ ...row, businessId })),
  });
  return count;
}

/**
 * Bloquea la asignación de códigos automáticos del negocio hasta que termine la transacción.
 * Así dos altas simultáneas nunca calculan el mismo "siguiente código".
 */
export async function lockProductCodes(db: DbClient, businessId: string) {
  const key = `product-code:${businessId}`;
  await db.$queryRaw`SELECT 1 FROM (SELECT pg_advisory_xact_lock(hashtext(${key}))) AS locked`;
}

/** Mayor código interno de 5 dígitos del negocio (0 si no hay ninguno). */
export async function findLastAutoCode(businessId: string, db: DbClient = prisma) {
  // El CASE evita convertir a número un código que no es de 5 dígitos.
  const rows = await db.$queryRaw<{ last: number | null }[]>`
    SELECT MAX(CASE WHEN sku ~ '^[0-9]{5}$' THEN sku::int END) AS last
    FROM product
    WHERE "businessId" = ${businessId}`;
  return rows[0]?.last ?? 0;
}

/** Otro producto del negocio con el mismo nombre (sin distinguir mayúsculas). */
export async function findProductByName(
  businessId: string,
  name: string,
  excludeProductId?: string,
) {
  return prisma.product.findFirst({
    where: {
      businessId,
      name: { equals: name, mode: "insensitive" },
      ...(excludeProductId ? { NOT: { id: excludeProductId } } : {}),
    },
    select: { id: true, name: true },
  });
}

/** Códigos ya usados en el negocio, para validar una importación sin consultar fila por fila. */
export async function listUsedCodes(businessId: string) {
  const products = await prisma.product.findMany({
    where: { businessId, OR: [{ barcode: { not: null } }, { sku: { not: null } }] },
    select: { barcode: true, sku: true },
  });
  return {
    barcodes: new Set(products.flatMap((p) => (p.barcode ? [p.barcode] : []))),
    skus: new Set(products.flatMap((p) => (p.sku ? [p.sku.toLowerCase()] : []))),
  };
}

/** Crea las categorías que falten (por nombre) y devuelve un mapa nombre en minúsculas → id. */
export async function ensureCategories(db: DbClient, businessId: string, names: string[]) {
  if (names.length > 0) {
    await db.category.createMany({
      data: names.map((name) => ({ businessId, name })),
      skipDuplicates: true,
    });
  }
  const categories = await db.category.findMany({
    where: { businessId },
    select: { id: true, name: true },
  });
  return new Map(categories.map((c) => [c.name.toLowerCase(), c.id]));
}

// ─── Historial de precios ────────────────────────────────────────────────────

export async function createPriceChange(
  db: DbClient,
  businessId: string,
  data: { productId: string; oldPriceCents: number; newPriceCents: number; userId: string },
) {
  await db.priceChange.create({ data: { ...data, businessId } });
}

export async function listPriceChanges(businessId: string, productId: string) {
  return prisma.priceChange.findMany({
    where: { businessId, productId },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true,
      oldPriceCents: true,
      newPriceCents: true,
      createdAt: true,
      user: { select: { name: true } },
    },
  });
}
