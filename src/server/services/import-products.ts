import "server-only";

import { randomUUID } from "node:crypto";

import { readSheet } from "read-excel-file/node";

import { Prisma } from "@/generated/prisma/client";
import {
  AUTO_CODES_EXHAUSTED_MESSAGE,
  formatAutoCode,
  highestAutoCode,
  MAX_AUTO_CODE,
} from "@/lib/product-code";
import { AppError } from "@/server/auth/errors";
import { assertCan } from "@/server/auth/permissions";
import type { AppSession } from "@/server/auth/types";
import {
  createProductRows,
  ensureCategories,
  findLastAutoCode,
  listCategories,
  listUsedCodes,
  lockProductCodes,
} from "@/server/db/catalog";
import { createStockMovements, getDefaultBranchId } from "@/server/db/stock";
import { inTransaction } from "@/server/db/transaction";
import { parseProductRows, type ImportRow, type RowError } from "@/server/import/product-rows";

import { audit } from "./audit";
import { requireBusiness } from "./context";

export const MAX_IMPORT_FILE_BYTES = 4 * 1024 * 1024;
const INSERT_CHUNK = 500;

export type ImportSummary = {
  validCount: number;
  errors: RowError[];
  newCategories: string[];
  preview: Pick<ImportRow, "rowNumber" | "name" | "barcode" | "categoryName" | "priceCents">[];
};

export type ImportResult = ImportSummary & { imported: number };

async function readFile(file: File) {
  if (file.size === 0) throw new AppError("Elegí un archivo .xlsx para importar.");
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    throw new AppError("El archivo pesa más de 4 MB. Dividilo en varios archivos más chicos.");
  }
  if (!file.name.toLowerCase().endsWith(".xlsx")) {
    throw new AppError("El archivo tiene que ser un Excel .xlsx. Usá la plantilla descargable.");
  }
  try {
    return await readSheet(Buffer.from(await file.arrayBuffer()));
  } catch {
    throw new AppError(
      "No pudimos leer el archivo. Abrilo en Excel, guardalo como .xlsx y probá de nuevo.",
    );
  }
}

async function analyze(businessId: string, file: File) {
  const sheet = await readFile(file);
  const [codes, categories] = await Promise.all([
    listUsedCodes(businessId),
    listCategories(businessId, { includeInactive: true }),
  ]);
  const parsed = parseProductRows(sheet, {
    usedBarcodes: codes.barcodes,
    usedSkus: codes.skus,
    existingCategories: new Map(categories.map((c) => [c.name.toLowerCase(), c.name])),
  });
  if (!parsed.ok) throw new AppError(parsed.fileError);
  return parsed;
}

function summarize(parsed: { rows: ImportRow[]; errors: RowError[]; newCategories: string[] }) {
  return {
    validCount: parsed.rows.length,
    errors: parsed.errors,
    newCategories: parsed.newCategories,
    preview: parsed.rows.slice(0, 10).map((row) => ({
      rowNumber: row.rowNumber,
      name: row.name,
      barcode: row.barcode,
      categoryName: row.categoryName,
      priceCents: row.priceCents,
    })),
  };
}

/**
 * Código interno de cada fila: el del archivo, o el siguiente automático si vino vacío.
 * Sigue después del mayor código de 5 dígitos entre la base y el archivo, para no chocar.
 */
async function assignMissingCodes(
  tx: Parameters<typeof lockProductCodes>[0],
  businessId: string,
  rows: ImportRow[],
): Promise<(string | null)[]> {
  if (rows.every((row) => row.sku)) return rows.map((row) => row.sku);
  await lockProductCodes(tx, businessId);
  let last = Math.max(
    await findLastAutoCode(businessId, tx),
    highestAutoCode(rows.map((row) => row.sku)),
  );
  const missing = rows.filter((row) => !row.sku).length;
  if (last + missing > MAX_AUTO_CODE) throw new AppError(AUTO_CODES_EXHAUSTED_MESSAGE);
  return rows.map((row) => row.sku ?? formatAutoCode(++last));
}

/** Lee y valida el archivo sin guardar nada: es la vista previa. */
export async function previewProductImport(
  session: AppSession,
  file: File,
): Promise<ImportSummary> {
  assertCan(session, "product.import");
  const { businessId } = requireBusiness(session);
  return summarize(await analyze(businessId, file));
}

/**
 * Importa las filas válidas en una transacción (las filas con error se informan y no se guardan).
 * Se vuelve a validar el archivo completo: nunca se confía en una vista previa anterior.
 */
export async function importProducts(session: AppSession, file: File): Promise<ImportResult> {
  assertCan(session, "product.import");
  const { businessId, userId } = requireBusiness(session);
  const parsed = await analyze(businessId, file);
  const summary = summarize(parsed);
  if (parsed.rows.length === 0) {
    throw new AppError("No hay filas válidas para importar. Corregí los errores y probá de nuevo.");
  }

  try {
    const imported = await inTransaction(
      async (tx) => {
        const categoryIds = await ensureCategories(tx, businessId, parsed.newCategories);
        const branchId = await getDefaultBranchId(tx, businessId);
        const skus = await assignMissingCodes(tx, businessId, parsed.rows);
        let count = 0;
        for (let i = 0; i < parsed.rows.length; i += INSERT_CHUNK) {
          const chunk = parsed.rows.slice(i, i + INSERT_CHUNK).map((row, index) => ({
            id: randomUUID(),
            stock: row.initialStock,
            name: row.name,
            barcode: row.barcode,
            sku: skus[i + index] ?? null,
            categoryId: row.categoryName
              ? (categoryIds.get(row.categoryName.toLowerCase()) ?? null)
              : null,
            priceCents: row.priceCents,
            costCents: row.costCents,
            minStock: row.minStock,
          }));
          count += await createProductRows(tx, businessId, chunk);
          // El stock inicial entra con su movimiento INITIAL en la misma transacción (regla 3).
          await createStockMovements(
            tx,
            chunk
              .filter((product) => product.stock > 0)
              .map((product) => ({
                businessId,
                branchId,
                productId: product.id,
                type: "INITIAL" as const,
                quantity: product.stock,
                stockAfter: product.stock,
                userId,
              })),
          );
        }
        await audit(
          {
            businessId,
            userId,
            action: "product.import",
            entity: "product",
            after: {
              fileName: file.name,
              imported: count,
              rowsWithErrors: parsed.errors.length,
              newCategories: parsed.newCategories,
            },
          },
          tx,
        );
        return count;
      },
      { timeoutMs: 60_000 },
    );
    return { ...summary, imported };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AppError(
        "Mientras importabas, alguien cargó un producto con uno de estos códigos. Volvé a subir el archivo.",
      );
    }
    throw error;
  }
}
