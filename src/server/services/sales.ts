import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { startOfDayInTimeZone, todayInTimeZone } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { AppError, ForbiddenError, NotFoundError } from "@/server/auth/errors";
import { assertCan, can, canVoidSale } from "@/server/auth/permissions";
import type { AppSession } from "@/server/auth/types";
import { getBusinessProfile } from "@/server/db/businesses";
import { createCashMovementRow, findOpenCashSession, holdOpenCashSession } from "@/server/db/cash";
import {
  createSaleRow,
  findSaleByRequestId,
  findSaleForVoid,
  findSaleProductByCode,
  findSaleProductsByIds,
  findSaleTicket,
  listSales as listSaleRows,
  markSaleVoided,
  nextTicketNumber,
  readProductsForSale,
  SALES_PAGE_SIZE,
  searchSaleProducts,
  type SaleTicketRow,
} from "@/server/db/sales";
import { inTransaction } from "@/server/db/transaction";
import {
  computePayments,
  computeSaleTotals,
  exceedsDiscountCap,
  PricingError,
} from "@/server/sales/pricing";
import { parseBusinessSettings } from "@/server/validation/business";
import {
  listSalesSchema,
  registerSaleSchema,
  searchSaleProductsSchema,
  voidSaleSchema,
} from "@/server/validation/sales";

import { audit } from "./audit";
import { NoOpenCashError } from "./cash";
import { requireBusiness } from "./context";
import { applyStockChange, InsufficientStockError } from "./stock";

/** Falta de stock al cobrar: lleva el producto para marcarlo en el carrito. */
export class SaleStockError extends AppError {
  constructor(
    message: string,
    readonly productId: string,
  ) {
    super(message);
    this.name = "SaleStockError";
  }
}

// ─── Productos para la caja ──────────────────────────────────────────────────

/** Lo que manda el lector: código de barras o código interno exacto. */
export async function findProductByCode(session: AppSession, code: string) {
  assertCan(session, "sale.create");
  const { businessId } = requireBusiness(session);
  const trimmed = code.trim();
  if (!trimmed || trimmed.length > 50) return null;
  return findSaleProductByCode(businessId, trimmed);
}

export async function searchProductsForSale(session: AppSession, input: unknown) {
  assertCan(session, "sale.create");
  const { businessId } = requireBusiness(session);
  const parsed = searchSaleProductsSchema.safeParse(input);
  if (!parsed.success) return [];
  return searchSaleProducts(businessId, parsed.data.q);
}

/** Precio y stock actuales de los productos del carrito (se consulta cada 30 segundos). */
export async function refreshCartProducts(session: AppSession, ids: unknown) {
  assertCan(session, "sale.create");
  const { businessId } = requireBusiness(session);
  const list = Array.isArray(ids)
    ? ids.filter((id): id is string => typeof id === "string").slice(0, 500)
    : [];
  return findSaleProductsByIds(businessId, list);
}

// ─── Registrar una venta ─────────────────────────────────────────────────────

/**
 * Registra una venta en una sola transacción (regla 4 de CLAUDE.md):
 * caja abierta, precios y costos leídos de la base, descuentos con el tope del vendedor,
 * pagos que suman el total, descuento de stock con su movimiento y ticket correlativo.
 * Si el mismo cobro llega dos veces (mismo clientRequestId), devuelve la venta ya creada.
 */
export async function registerSale(session: AppSession, input: unknown) {
  assertCan(session, "sale.create");
  const { businessId, userId, role } = requireBusiness(session);
  const data = registerSaleSchema.parse(input);

  const existing = await findSaleByRequestId(businessId, data.clientRequestId);
  if (existing) return getSaleTicketData(businessId, existing.id);

  const ids = data.items.map((item) => item.productId);
  if (new Set(ids).size !== ids.length) {
    throw new AppError(
      "Hay un producto repetido en el carrito. Sumá la cantidad en una sola línea.",
    );
  }
  const hasDiscount =
    data.items.some((item) => (item.discount?.value ?? 0) > 0) ||
    (data.saleDiscount?.value ?? 0) > 0;
  if (hasDiscount) assertCan(session, "sale.discount");

  const profile = await getBusinessProfile(businessId);
  const settings = parseBusinessSettings(profile?.settings);

  let saleId: string;
  try {
    saleId = await inTransaction(async (tx) => {
      const cash = await findOpenCashSession(businessId, userId, tx);
      if (!cash || !(await holdOpenCashSession(tx, businessId, cash.id))) {
        throw new NoOpenCashError();
      }

      const products = new Map(
        (await readProductsForSale(tx, businessId, ids)).map((product) => [product.id, product]),
      );
      for (const item of data.items) {
        const product = products.get(item.productId);
        if (!product) throw new AppError("Uno de los productos ya no existe. Quitalo del carrito.");
        if (!product.active) {
          throw new SaleStockError(
            `${product.name} está desactivado y no se puede vender.`,
            product.id,
          );
        }
      }

      const totals = computeSaleTotals(
        data.items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          unitPriceCents: products.get(item.productId)!.priceCents,
          discount: item.discount,
        })),
        data.saleDiscount,
      );
      if (role === "SELLER" && exceedsDiscountCap(totals, settings.maxSellerDiscountPercent)) {
        throw new AppError(
          `El descuento supera tu tope del ${settings.maxSellerDiscountPercent}%. Pedile al administrador que lo aplique.`,
        );
      }
      const payments = computePayments(totals.totalCents, data.payments);

      // El número de ticket se pide al final para bloquear lo menos posible al negocio.
      const sale = await createSaleRow(tx, {
        businessId,
        branchId: cash.branchId,
        cashSessionId: cash.id,
        sellerId: userId,
        ticketNumber: await nextTicketNumber(tx, businessId),
        clientRequestId: data.clientRequestId,
        subtotalCents: totals.subtotalCents,
        discountCents: totals.saleDiscountCents,
        totalCents: totals.totalCents,
        items: totals.lines.map((line) => {
          const product = products.get(line.productId)!;
          return {
            productId: line.productId,
            productName: product.name,
            quantity: line.quantity,
            unitPriceCents: line.unitPriceCents,
            unitCostCents: product.costCents,
            discountCents: line.discountCents,
            totalCents: line.totalCents,
          };
        }),
        payments: payments.map((payment) => ({
          method: payment.method,
          amountCents: payment.amountCents,
          receivedCents: payment.receivedCents,
          changeCents: payment.changeCents,
        })),
      });

      // Mismo orden siempre (por id) para que dos ventas simultáneas no se traben entre sí.
      for (const line of [...totals.lines].sort((a, b) => a.productId.localeCompare(b.productId))) {
        try {
          await applyStockChange(
            tx,
            { businessId, userId, branchId: cash.branchId },
            {
              productId: line.productId,
              quantity: -line.quantity,
              type: "SALE",
              saleId: sale.id,
              allowNegative: settings.allowNegativeStock,
              insufficientMessage: (name, stock) =>
                `No hay stock suficiente de ${name}: quedan ${stock}.`,
            },
          );
        } catch (error) {
          if (error instanceof InsufficientStockError) {
            throw new SaleStockError(error.message, line.productId);
          }
          throw error;
        }
      }

      await audit(
        {
          businessId,
          userId,
          action: "sale.create",
          entity: "sale",
          entityId: sale.id,
          after: {
            ticketNumber: sale.ticketNumber,
            totalCents: totals.totalCents,
            discountCents: totals.totalDiscountCents,
          },
        },
        tx,
      );
      return sale.id;
    });
  } catch (error) {
    if (error instanceof PricingError) throw new AppError(error.message);
    // Dos envíos del mismo cobro al mismo tiempo: el segundo choca con la clave única.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const duplicate = await findSaleByRequestId(businessId, data.clientRequestId);
      if (duplicate) return getSaleTicketData(businessId, duplicate.id);
    }
    throw error;
  }
  return getSaleTicketData(businessId, saleId);
}

// ─── Ticket ──────────────────────────────────────────────────────────────────

export type SaleTicket = SaleTicketRow & {
  businessName: string;
  ticketHeader: string;
  ticketFooter: string;
  timezone: string;
};

async function getSaleTicketData(businessId: string, saleId: string): Promise<SaleTicket> {
  const [sale, profile] = await Promise.all([
    findSaleTicket(businessId, saleId),
    getBusinessProfile(businessId),
  ]);
  if (!sale || !profile) throw new NotFoundError("No encontramos esa venta en tu negocio.");
  const settings = parseBusinessSettings(profile.settings);
  return {
    ...sale,
    businessName: profile.name,
    ticketHeader: settings.ticketHeader,
    ticketFooter: settings.ticketFooter,
    timezone: profile.timezone,
  };
}

/** Ticket de una venta. El admin ve cualquiera; el vendedor, solo las suyas. */
export async function getSaleTicket(session: AppSession, saleId: string) {
  assertCan(session, "sale.create");
  const { businessId, userId } = requireBusiness(session);
  const ticket = await getSaleTicketData(businessId, saleId);
  if (ticket.sellerId !== userId && !can(session, "sale.viewAll")) throw new ForbiddenError();
  const isFromToday =
    todayInTimeZone(ticket.timezone, ticket.createdAt) === todayInTimeZone(ticket.timezone);
  return {
    ticket,
    canVoid:
      ticket.status === "COMPLETED" &&
      canVoidSale(session, {
        businessId,
        sellerId: ticket.sellerId,
        isFromToday,
        cashSessionOpen: ticket.cashSession.status === "OPEN",
      }),
  };
}

// ─── Anular una venta ────────────────────────────────────────────────────────

/**
 * Anula una venta (regla 5): devuelve el stock, saca el efectivo cobrado de la caja y deja
 * motivo, usuario y hora. Si la caja de la venta sigue abierta, la devolución sale de esa caja;
 * si ya cerró, solo puede anular el admin y la devolución sale de su caja abierta.
 */
export async function voidSale(session: AppSession, input: unknown) {
  assertCan(session, "sale.void");
  const { businessId, userId } = requireBusiness(session);
  const { saleId, reason } = voidSaleSchema.parse(input);
  const profile = await getBusinessProfile(businessId);
  const timezone = profile?.timezone ?? "America/Argentina/Tucuman";

  await inTransaction(async (tx) => {
    const sale = await findSaleForVoid(tx, businessId, saleId);
    if (!sale) throw new NotFoundError("No encontramos esa venta en tu negocio.");
    if (sale.status === "VOIDED") throw new AppError("Esa venta ya estaba anulada.");

    const cashOpen = sale.cashSession.status === "OPEN";
    const allowed = canVoidSale(session, {
      businessId,
      sellerId: sale.sellerId,
      isFromToday: todayInTimeZone(timezone, sale.createdAt) === todayInTimeZone(timezone),
      cashSessionOpen: cashOpen,
    });
    if (!allowed) {
      throw new ForbiddenError(
        cashOpen
          ? "Solo podés anular tus propias ventas del día. Pedile al administrador que la anule."
          : "La caja de esa venta ya cerró: solo el administrador puede anularla.",
      );
    }

    const cashCents = sale.payments
      .filter((payment) => payment.method === "CASH")
      .reduce((sum, payment) => sum + payment.amountCents, 0);
    let refundCashSessionId: string | null = null;
    if (cashCents > 0) {
      if (cashOpen && (await holdOpenCashSession(tx, businessId, sale.cashSession.id))) {
        refundCashSessionId = sale.cashSession.id;
      } else {
        const own = await findOpenCashSession(businessId, userId, tx);
        if (!own || !(await holdOpenCashSession(tx, businessId, own.id))) {
          throw new AppError(
            `Para devolver ${formatCents(cashCents)} en efectivo necesitás tener tu caja abierta. Abrila y volvé a anular.`,
          );
        }
        refundCashSessionId = own.id;
      }
    }

    if (
      !(await markSaleVoided(tx, businessId, saleId, { voidedById: userId, voidReason: reason }))
    ) {
      throw new AppError("Esa venta ya estaba anulada.");
    }
    for (const item of [...sale.items].sort((a, b) => a.productId.localeCompare(b.productId))) {
      await applyStockChange(
        tx,
        { businessId, userId, branchId: sale.branchId },
        {
          productId: item.productId,
          quantity: item.quantity,
          type: "SALE_VOID",
          saleId,
          allowNegative: true,
        },
      );
    }
    if (refundCashSessionId) {
      await createCashMovementRow(tx, {
        businessId,
        cashSessionId: refundCashSessionId,
        type: "REFUND",
        amountCents: cashCents,
        reason: `Anulación del ticket ${sale.ticketNumber}: ${reason}`,
        userId,
        saleId,
      });
    }
    await audit(
      {
        businessId,
        userId,
        action: "sale.void",
        entity: "sale",
        entityId: saleId,
        before: { status: "COMPLETED", totalCents: sale.totalCents },
        after: { status: "VOIDED", reason, refundCashCents: cashCents, refundCashSessionId },
      },
      tx,
    );
  });
}

// ─── Listados ────────────────────────────────────────────────────────────────

/** Ventas del negocio con filtros (admin). */
export async function listSales(session: AppSession, input: unknown) {
  assertCan(session, "sale.viewAll");
  const { businessId } = requireBusiness(session);
  const filters = listSalesSchema.parse(input ?? {});
  const profile = await getBusinessProfile(businessId);
  const timezone = profile?.timezone ?? "America/Argentina/Tucuman";
  const result = await listSaleRows(businessId, {
    sellerId: filters.sellerId,
    status: filters.status,
    from: filters.from ? startOfDayInTimeZone(filters.from, timezone) : null,
    to: filters.to ? startOfDayInTimeZone(filters.to, timezone, 1) : null,
    page: filters.page,
  });
  return { ...result, filters, timezone, page: filters.page, pageSize: SALES_PAGE_SIZE };
}

/** Ventas de hoy del propio usuario (vendedor o admin en su caja). */
export async function listMySalesToday(session: AppSession) {
  assertCan(session, "sale.create");
  const { businessId, userId } = requireBusiness(session);
  const profile = await getBusinessProfile(businessId);
  const timezone = profile?.timezone ?? "America/Argentina/Tucuman";
  const today = todayInTimeZone(timezone);
  const result = await listSaleRows(businessId, {
    sellerId: userId,
    status: "",
    from: startOfDayInTimeZone(today, timezone),
    to: startOfDayInTimeZone(today, timezone, 1),
    page: 1,
    pageSize: 500,
  });
  return { ...result, timezone };
}
