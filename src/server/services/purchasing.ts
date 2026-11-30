import "server-only";

import { startOfDayInTimeZone, todayInTimeZone } from "@/lib/dates";
import { AppError, NotFoundError } from "@/server/auth/errors";
import { assertCan } from "@/server/auth/permissions";
import type { AppSession } from "@/server/auth/types";
import { getBusinessTimezone } from "@/server/db/businesses";
import {
  createPurchaseRow,
  createSupplierRow,
  findPurchaseDetail,
  findPurchaseForVoid,
  findSupplier,
  findSupplierByName,
  hasLaterPurchaseOfProduct,
  listPurchases as listPurchaseRows,
  listSuppliers as listSupplierRows,
  lockProductsForPurchase,
  markPurchaseVoided,
  PURCHASES_PAGE_SIZE,
  setProductCost,
  updateSupplierRow,
} from "@/server/db/purchasing";
import { getDefaultBranchId } from "@/server/db/stock";
import { inTransaction } from "@/server/db/transaction";
import { setActiveSchema } from "@/server/validation/catalog";
import {
  createPurchaseSchema,
  supplierFieldsSchema,
  updateSupplierSchema,
  voidPurchaseSchema,
} from "@/server/validation/purchasing";

import { audit } from "./audit";
import { requireBusiness } from "./context";
import { applyStockChange } from "./stock";

// ─── Proveedores ─────────────────────────────────────────────────────────────

export async function listSuppliers(session: AppSession, options = { includeInactive: false }) {
  assertCan(session, "purchase.manage");
  const { businessId } = requireBusiness(session);
  return listSupplierRows(businessId, options);
}

export async function createSupplier(session: AppSession, input: unknown) {
  assertCan(session, "purchase.manage");
  const { businessId, userId } = requireBusiness(session);
  const data = supplierFieldsSchema.parse(input);
  if (await findSupplierByName(businessId, data.name)) {
    throw new AppError(`Ya existe el proveedor "${data.name}".`);
  }
  return inTransaction(async (tx) => {
    const supplier = await createSupplierRow(tx, businessId, data);
    await audit(
      {
        businessId,
        userId,
        action: "supplier.create",
        entity: "supplier",
        entityId: supplier.id,
        after: data,
      },
      tx,
    );
    return supplier;
  });
}

export async function updateSupplier(session: AppSession, input: unknown) {
  assertCan(session, "purchase.manage");
  const { businessId, userId } = requireBusiness(session);
  const { supplierId, ...data } = updateSupplierSchema.parse(input);
  const sameName = await findSupplierByName(businessId, data.name);
  if (sameName && sameName.id !== supplierId) {
    throw new AppError(`Ya existe el proveedor "${data.name}".`);
  }
  await inTransaction(async (tx) => {
    const updated = await updateSupplierRow(tx, businessId, supplierId, data);
    if (!updated) throw new NotFoundError("No encontramos ese proveedor en tu negocio.");
    await audit(
      {
        businessId,
        userId,
        action: "supplier.update",
        entity: "supplier",
        entityId: supplierId,
        after: data,
      },
      tx,
    );
  });
}

export async function setSupplierActive(session: AppSession, input: unknown, active: boolean) {
  assertCan(session, "purchase.manage");
  const { businessId, userId } = requireBusiness(session);
  const { id } = setActiveSchema.parse(input);
  await inTransaction(async (tx) => {
    const updated = await updateSupplierRow(tx, businessId, id, { active });
    if (!updated) throw new NotFoundError("No encontramos ese proveedor en tu negocio.");
    await audit(
      {
        businessId,
        userId,
        action: active ? "supplier.reactivate" : "supplier.deactivate",
        entity: "supplier",
        entityId: id,
        after: { active },
      },
      tx,
    );
  });
}

// ─── Compras ─────────────────────────────────────────────────────────────────

/**
 * Registra una compra confirmada en una sola transacción: crea la compra y sus ítems, suma stock
 * (movimientos PURCHASE) y deja como costo de cada producto el de esta compra (costo de la última
 * compra, pendiente #5 opción A). El total se calcula acá: lo que manda el navegador no se usa.
 */
export async function createPurchase(session: AppSession, input: unknown) {
  assertCan(session, "purchase.manage");
  const { businessId, userId } = requireBusiness(session);
  const data = createPurchaseSchema.parse(input);

  const supplier = await findSupplier(businessId, data.supplierId);
  if (!supplier || !supplier.active) {
    throw new AppError("El proveedor elegido no existe o está desactivado.");
  }
  const timeZone = await getBusinessTimezone(businessId);
  if (data.date > todayInTimeZone(timeZone)) {
    throw new AppError("La fecha de la compra no puede ser futura.");
  }
  const totalCents = data.items.reduce((sum, item) => sum + item.quantity * item.unitCost, 0);
  if (!Number.isSafeInteger(totalCents) || totalCents > 2_000_000_000) {
    throw new AppError("El total de la compra es demasiado grande. Dividila en varias compras.");
  }

  return inTransaction(async (tx) => {
    const productIds = data.items.map((item) => item.productId);
    const products = await lockProductsForPurchase(tx, businessId, productIds);
    const byId = new Map(products.map((product) => [product.id, product]));
    for (const item of data.items) {
      const product = byId.get(item.productId);
      if (!product) throw new AppError("Uno de los productos no existe en tu negocio.");
      if (!product.active) {
        throw new AppError(`"${product.name}" está desactivado. Reactivalo para comprarlo.`);
      }
    }

    const purchase = await createPurchaseRow(tx, {
      businessId,
      supplierId: data.supplierId,
      date: startOfDayInTimeZone(data.date, timeZone),
      invoiceNumber: data.invoiceNumber,
      totalCents,
      userId,
      items: data.items.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
        unitCostCents: item.unitCost,
        previousCostCents: byId.get(item.productId)!.costCents,
      })),
    });

    const branchId = await getDefaultBranchId(tx, businessId);
    for (const item of data.items) {
      await applyStockChange(
        tx,
        { businessId, userId, branchId },
        {
          productId: item.productId,
          quantity: item.quantity,
          type: "PURCHASE",
          purchaseId: purchase.id,
        },
      );
      await setProductCost(tx, businessId, item.productId, item.unitCost);
    }

    await audit(
      {
        businessId,
        userId,
        action: "purchase.create",
        entity: "purchase",
        entityId: purchase.id,
        after: {
          supplier: supplier.name,
          date: data.date,
          invoiceNumber: data.invoiceNumber,
          totalCents,
          items: data.items.length,
        },
      },
      tx,
    );
    return purchase;
  });
}

/**
 * Anula una compra: resta lo que sumó (movimientos PURCHASE_VOID) y vuelve cada producto al costo
 * anterior, salvo que después haya otra compra de ese producto. Si el stock quedaría negativo
 * (ya se vendió parte), se bloquea y se pide un ajuste.
 */
export async function voidPurchase(session: AppSession, input: unknown) {
  assertCan(session, "purchase.manage");
  const { businessId, userId } = requireBusiness(session);
  const { purchaseId, reason } = voidPurchaseSchema.parse(input);

  await inTransaction(async (tx) => {
    const purchase = await findPurchaseForVoid(tx, businessId, purchaseId);
    if (!purchase) throw new NotFoundError("No encontramos esa compra en tu negocio.");

    const voided = await markPurchaseVoided(tx, businessId, purchaseId, {
      voidReason: reason,
      voidedById: userId,
    });
    if (!voided) throw new AppError("Esta compra ya estaba anulada.");

    const branchId = await getDefaultBranchId(tx, businessId);
    for (const item of purchase.items) {
      await applyStockChange(
        tx,
        { businessId, userId, branchId },
        {
          productId: item.productId,
          quantity: -item.quantity,
          type: "PURCHASE_VOID",
          purchaseId,
          note: reason,
          insufficientMessage: (name, stock) =>
            `No se puede anular: quedan ${stock} de ${name} y la compra sumó ${item.quantity}. Hacé un ajuste de stock.`,
        },
      );
      const newer = await hasLaterPurchaseOfProduct(
        tx,
        businessId,
        item.productId,
        purchase.createdAt,
        purchaseId,
      );
      if (!newer) {
        await setProductCost(tx, businessId, item.productId, item.previousCostCents);
      }
    }

    await audit(
      {
        businessId,
        userId,
        action: "purchase.void",
        entity: "purchase",
        entityId: purchaseId,
        before: { status: "CONFIRMED", totalCents: purchase.totalCents },
        after: { status: "VOIDED", reason },
      },
      tx,
    );
  });
}

export async function listPurchases(session: AppSession, page = 1) {
  assertCan(session, "purchase.manage");
  const { businessId } = requireBusiness(session);
  const safePage = Number.isSafeInteger(page) && page > 0 ? page : 1;
  const result = await listPurchaseRows(businessId, safePage);
  return { ...result, page: safePage, pageSize: PURCHASES_PAGE_SIZE };
}

export async function getPurchase(session: AppSession, purchaseId: string) {
  assertCan(session, "purchase.manage");
  const { businessId } = requireBusiness(session);
  const purchase = await findPurchaseDetail(businessId, purchaseId);
  if (!purchase) throw new NotFoundError("No encontramos esa compra en tu negocio.");
  return purchase;
}
