import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { AUTO_CODES_EXHAUSTED_MESSAGE, nextAutoCode } from "@/lib/product-code";
import { AppError, NotFoundError } from "@/server/auth/errors";
import { assertCan, can } from "@/server/auth/permissions";
import type { AppSession } from "@/server/auth/types";
import {
  createCategoryRow,
  createPriceChange,
  createProductRow,
  findCategory,
  findCategoryByName,
  findCodeConflict,
  findLastAutoCode,
  findProductByName,
  findProductWithCost,
  listCategories as listCategoryRows,
  listPriceChanges,
  listProducts as listProductRows,
  lockProductCodes,
  PAGE_SIZE,
  updateCategoryRow,
  updateProductRow,
  type ProductRow,
  type ProductWithCostRow,
} from "@/server/db/catalog";
import type { DbClient } from "@/server/db/audit";
import { inTransaction } from "@/server/db/transaction";
import {
  createCategorySchema,
  createProductSchema,
  listProductsSchema,
  productHintsSchema,
  setActiveSchema,
  updateCategorySchema,
  updateProductSchema,
  type ProductFields,
} from "@/server/validation/catalog";

import { audit } from "./audit";
import { requireBusiness } from "./context";
import { applyStockChange } from "./stock";

// ─── Categorías ──────────────────────────────────────────────────────────────

export async function listCategories(session: AppSession, options = { includeInactive: false }) {
  assertCan(session, "stock.view");
  const { businessId } = requireBusiness(session);
  const includeInactive = options.includeInactive && can(session, "product.manage");
  return listCategoryRows(businessId, { includeInactive });
}

export async function createCategory(session: AppSession, input: unknown) {
  assertCan(session, "product.manage");
  const { businessId, userId } = requireBusiness(session);
  const { name } = createCategorySchema.parse(input);

  if (await findCategoryByName(businessId, name)) {
    throw new AppError(`Ya existe la categoría "${name}".`);
  }
  return inTransaction(async (tx) => {
    const category = await createCategoryRow(tx, businessId, name);
    await audit(
      {
        businessId,
        userId,
        action: "category.create",
        entity: "category",
        entityId: category.id,
        after: { name },
      },
      tx,
    );
    return category;
  });
}

export async function renameCategory(session: AppSession, input: unknown) {
  assertCan(session, "product.manage");
  const { businessId, userId } = requireBusiness(session);
  const { categoryId, name } = updateCategorySchema.parse(input);

  const current = await findCategory(businessId, categoryId);
  if (!current) throw new NotFoundError("No encontramos esa categoría en tu negocio.");
  const sameName = await findCategoryByName(businessId, name);
  if (sameName && sameName.id !== categoryId) {
    throw new AppError(`Ya existe la categoría "${name}".`);
  }
  await inTransaction(async (tx) => {
    await updateCategoryRow(tx, businessId, categoryId, { name });
    await audit(
      {
        businessId,
        userId,
        action: "category.update",
        entity: "category",
        entityId: categoryId,
        before: { name: current.name },
        after: { name },
      },
      tx,
    );
  });
}

export async function setCategoryActive(session: AppSession, input: unknown, active: boolean) {
  assertCan(session, "product.manage");
  const { businessId, userId } = requireBusiness(session);
  const { id } = setActiveSchema.parse(input);
  await inTransaction(async (tx) => {
    const updated = await updateCategoryRow(tx, businessId, id, { active });
    if (!updated) throw new NotFoundError("No encontramos esa categoría en tu negocio.");
    await audit(
      {
        businessId,
        userId,
        action: active ? "category.reactivate" : "category.deactivate",
        entity: "category",
        entityId: id,
        after: { active },
      },
      tx,
    );
  });
}

// ─── Productos ───────────────────────────────────────────────────────────────

export type ProductList =
  | { withCost: true; items: ProductWithCostRow[]; total: number; page: number; pageSize: number }
  | { withCost: false; items: ProductRow[]; total: number; page: number; pageSize: number };

/**
 * Lista productos del negocio. Admin: con costo y con filtro de estado.
 * Vendedor: sin costo (no se lee de la base) y solo productos activos.
 */
export async function listProducts(session: AppSession, input: unknown): Promise<ProductList> {
  assertCan(session, "stock.view");
  const { businessId } = requireBusiness(session);
  const filters = listProductsSchema.parse(input ?? {});
  const page = { page: filters.page, pageSize: PAGE_SIZE };

  if (can(session, "cost.view")) {
    const result = await listProductRows(businessId, filters, { withCost: true });
    return { withCost: true, ...result, ...page };
  }
  const result = await listProductRows(
    businessId,
    { ...filters, status: "active" },
    { withCost: false },
  );
  return { withCost: false, ...result, ...page };
}

export async function getProductForEdit(session: AppSession, productId: string) {
  assertCan(session, "product.manage");
  const { businessId } = requireBusiness(session);
  const product = await findProductWithCost(businessId, productId);
  if (!product) throw new NotFoundError("No encontramos ese producto en tu negocio.");
  const priceHistory = await listPriceChanges(businessId, productId);
  return { product, priceHistory };
}

async function assertValidRelations(businessId: string, fields: ProductFields, productId?: string) {
  if (fields.categoryId && !(await findCategory(businessId, fields.categoryId))) {
    throw new AppError("La categoría elegida no existe en tu negocio.");
  }
  const conflict = await findCodeConflict(businessId, fields, productId);
  if (conflict) {
    const code =
      fields.barcode && conflict.barcode === fields.barcode
        ? `el código de barras ${fields.barcode}`
        : `el código interno ${fields.sku ?? ""}`;
    throw new AppError(`Ya existe "${conflict.name}" con ${code}. Usá otro código.`);
  }
}

function toProductData(fields: ProductFields) {
  return {
    name: fields.name,
    barcode: fields.barcode,
    sku: fields.sku,
    categoryId: fields.categoryId,
    priceCents: fields.price,
    costCents: fields.cost,
    minStock: fields.minStock,
  };
}

/** Si dos guardados compiten por el mismo código, la base lo rechaza: lo traducimos a español. */
function translateUniqueError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    throw new AppError("Ya existe otro producto con ese código de barras o código interno.");
  }
  throw error;
}

/**
 * Asigna el siguiente código automático dentro de la transacción, con el negocio bloqueado
 * para que dos altas simultáneas no reciban el mismo número.
 */
async function assignAutoCode(tx: DbClient, businessId: string): Promise<string> {
  await lockProductCodes(tx, businessId);
  const code = nextAutoCode(await findLastAutoCode(businessId, tx));
  if (!code) throw new AppError(AUTO_CODES_EXHAUSTED_MESSAGE);
  return code;
}

/** Código que se propone en el formulario de alta (puede quedar viejo: al guardar se recalcula). */
export async function suggestNextProductCode(session: AppSession): Promise<string | null> {
  assertCan(session, "product.manage");
  const { businessId } = requireBusiness(session);
  return nextAutoCode(await findLastAutoCode(businessId));
}

/** Avisos en vivo del formulario: código de barras ya usado y nombre repetido. */
export async function getProductHints(session: AppSession, input: unknown) {
  assertCan(session, "product.manage");
  const { businessId } = requireBusiness(session);
  const { name, barcode, productId } = productHintsSchema.parse(input);
  const exclude = productId || undefined;
  const [barcodeConflict, sameName] = await Promise.all([
    barcode ? findCodeConflict(businessId, { barcode, sku: null }, exclude) : null,
    name.length >= 2 ? findProductByName(businessId, name, exclude) : null,
  ]);
  return {
    barcodeOwner: barcodeConflict?.name ?? null,
    sameName: sameName?.name ?? null,
  };
}

export async function createProduct(session: AppSession, input: unknown) {
  assertCan(session, "product.manage");
  const { businessId, userId } = requireBusiness(session);
  const { initialStock, suggestedSku, ...fields } = createProductSchema.parse(input);
  // Vacío o igual al sugerido: el código lo asigna el sistema al guardar.
  const autoCode = !fields.sku || fields.sku === suggestedSku;
  await assertValidRelations(businessId, autoCode ? { ...fields, sku: null } : fields);

  return inTransaction(async (tx) => {
    const sku = autoCode ? await assignAutoCode(tx, businessId) : fields.sku;
    const product = await createProductRow(tx, businessId, { ...toProductData(fields), sku });
    if (initialStock > 0) {
      await applyStockChange(
        tx,
        { businessId, userId },
        { productId: product.id, quantity: initialStock, type: "INITIAL" },
      );
    }
    await audit(
      {
        businessId,
        userId,
        action: "product.create",
        entity: "product",
        entityId: product.id,
        after: {
          name: product.name,
          priceCents: product.priceCents,
          barcode: product.barcode,
          sku: product.sku,
          initialStock,
        },
      },
      tx,
    );
    return product;
  }).catch(translateUniqueError);
}

export async function updateProduct(session: AppSession, input: unknown) {
  assertCan(session, "product.manage");
  const { businessId, userId } = requireBusiness(session);
  const { productId, ...fields } = updateProductSchema.parse(input);

  const current = await findProductWithCost(businessId, productId);
  if (!current) throw new NotFoundError("No encontramos ese producto en tu negocio.");
  await assertValidRelations(businessId, fields, productId);

  const data = toProductData(fields);
  await inTransaction(async (tx) => {
    // Si se borró el código interno, se asigna el siguiente: todo producto tiene uno.
    if (!data.sku) data.sku = await assignAutoCode(tx, businessId);
    await updateProductRow(tx, businessId, productId, data);
    if (current.priceCents !== data.priceCents) {
      await createPriceChange(tx, businessId, {
        productId,
        oldPriceCents: current.priceCents,
        newPriceCents: data.priceCents,
        userId,
      });
    }
    await audit(
      {
        businessId,
        userId,
        action: current.priceCents !== data.priceCents ? "product.price_change" : "product.update",
        entity: "product",
        entityId: productId,
        before: {
          name: current.name,
          barcode: current.barcode,
          sku: current.sku,
          priceCents: current.priceCents,
          costCents: current.costCents,
          minStock: current.minStock,
          categoryId: current.category?.id ?? null,
        },
        after: data,
      },
      tx,
    );
  }).catch(translateUniqueError);
}

export async function setProductActive(session: AppSession, input: unknown, active: boolean) {
  assertCan(session, "product.manage");
  const { businessId, userId } = requireBusiness(session);
  const { id } = setActiveSchema.parse(input);
  await inTransaction(async (tx) => {
    const updated = await updateProductRow(tx, businessId, id, { active });
    if (!updated) throw new NotFoundError("No encontramos ese producto en tu negocio.");
    await audit(
      {
        businessId,
        userId,
        action: active ? "product.reactivate" : "product.deactivate",
        entity: "product",
        entityId: id,
        after: { active },
      },
      tx,
    );
  });
}
