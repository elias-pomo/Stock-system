/**
 * Validación pura de las filas de la plantilla de productos (sin base de datos).
 * Recibe las filas leídas del Excel y los códigos que ya existen en el negocio,
 * y devuelve las filas válidas y los errores por fila, sin frenar en el primer error.
 */
import { createProductSchema } from "@/server/validation/catalog";

export const MAX_IMPORT_ROWS = 5000;

/** Columnas de la plantilla, en orden. Las marcadas como requeridas no pueden faltar. */
export const TEMPLATE_COLUMNS = [
  { key: "name", header: "Nombre", required: true },
  { key: "barcode", header: "Código de barras", required: false },
  { key: "sku", header: "Código interno", required: false },
  { key: "category", header: "Categoría", required: false },
  { key: "price", header: "Precio", required: true },
  { key: "cost", header: "Costo", required: false },
  { key: "minStock", header: "Stock mínimo", required: false },
  { key: "initialStock", header: "Stock inicial", required: false },
] as const;

type ColumnKey = (typeof TEMPLATE_COLUMNS)[number]["key"];
type Cell = string | number | boolean | Date | null;

export type ImportRow = {
  /** Número de fila en el Excel (la 1 es el encabezado). */
  rowNumber: number;
  name: string;
  barcode: string | null;
  sku: string | null;
  categoryName: string | null;
  priceCents: number;
  costCents: number;
  minStock: number;
  initialStock: number;
};

export type RowError = { rowNumber: number; messages: string[] };

export type ParsedImport =
  | { ok: false; fileError: string }
  | { ok: true; rows: ImportRow[]; errors: RowError[]; newCategories: string[] };

function normalizeHeader(value: Cell): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\*/g, "")
    .trim()
    .toLowerCase();
}

function cellToText(value: Cell): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString();
  // Los códigos de barras numéricos llegan como número: se pasan a texto sin decimales.
  if (typeof value === "number") return Number.isInteger(value) ? String(value) : String(value);
  return String(value).trim();
}

function isEmptyRow(row: Cell[]): boolean {
  return row.every((cell) => cellToText(cell) === "");
}

export function parseProductRows(
  sheet: Cell[][],
  context: {
    usedBarcodes: Set<string>;
    usedSkus: Set<string>; // en minúsculas
    existingCategories: Map<string, string>; // nombre en minúsculas → nombre original
  },
): ParsedImport {
  const [headerRow, ...dataRows] = sheet;
  if (!headerRow) {
    return { ok: false, fileError: "El archivo está vacío. Usá la plantilla descargable." };
  }

  const headers = headerRow.map(normalizeHeader);
  const columnIndex = new Map<ColumnKey, number>();
  for (const column of TEMPLATE_COLUMNS) {
    const index = headers.indexOf(normalizeHeader(column.header));
    if (index >= 0) columnIndex.set(column.key, index);
  }
  const missing = TEMPLATE_COLUMNS.filter((c) => c.required && !columnIndex.has(c.key));
  if (missing.length > 0) {
    return {
      ok: false,
      fileError: `Faltan columnas obligatorias: ${missing.map((c) => c.header).join(", ")}. Usá la plantilla descargable.`,
    };
  }

  const nonEmpty = dataRows
    .map((row, i) => ({ row, rowNumber: i + 2 }))
    .filter(({ row }) => !isEmptyRow(row));
  if (nonEmpty.length === 0) {
    return { ok: false, fileError: "La plantilla no tiene productos cargados." };
  }
  if (nonEmpty.length > MAX_IMPORT_ROWS) {
    return {
      ok: false,
      fileError: `El archivo tiene ${nonEmpty.length} productos y el máximo por importación es ${MAX_IMPORT_ROWS}. Dividilo en varios archivos.`,
    };
  }

  const read = (row: Cell[], key: ColumnKey): Cell => {
    const index = columnIndex.get(key);
    return index === undefined ? null : (row[index] ?? null);
  };

  const rows: ImportRow[] = [];
  const errors: RowError[] = [];
  const seenBarcodes = new Map<string, number>();
  const seenSkus = new Map<string, number>();
  const newCategories = new Map<string, string>();

  for (const { row, rowNumber } of nonEmpty) {
    const messages: string[] = [];
    const price = read(row, "price");
    const cost = read(row, "cost");
    const minStock = read(row, "minStock");
    const initialStock = read(row, "initialStock");
    const parsed = createProductSchema.safeParse({
      name: cellToText(read(row, "name")),
      barcode: cellToText(read(row, "barcode")),
      sku: cellToText(read(row, "sku")),
      price: typeof price === "number" ? price : cellToText(price),
      cost: typeof cost === "number" ? cost : cellToText(cost),
      minStock: typeof minStock === "number" ? minStock : cellToText(minStock),
      initialStock: typeof initialStock === "number" ? initialStock : cellToText(initialStock),
    });

    if (!parsed.success) {
      messages.push(...parsed.error.issues.map((issue) => issue.message));
    }

    const barcode = parsed.success ? parsed.data.barcode : null;
    const sku = parsed.success ? parsed.data.sku : null;
    if (barcode) {
      if (context.usedBarcodes.has(barcode)) {
        messages.push(`El código de barras ${barcode} ya existe en tu negocio.`);
      } else if (seenBarcodes.has(barcode)) {
        messages.push(
          `El código de barras ${barcode} está repetido en el archivo (fila ${seenBarcodes.get(barcode)}).`,
        );
      }
    }
    if (sku) {
      const key = sku.toLowerCase();
      if (context.usedSkus.has(key)) {
        messages.push(`El código interno ${sku} ya existe en tu negocio.`);
      } else if (seenSkus.has(key)) {
        messages.push(
          `El código interno ${sku} está repetido en el archivo (fila ${seenSkus.get(key)}).`,
        );
      }
    }

    const categoryText = cellToText(read(row, "category"));
    if (categoryText.length > 60) {
      messages.push("La categoría puede tener hasta 60 caracteres.");
    }

    if (messages.length > 0 || !parsed.success) {
      errors.push({ rowNumber, messages });
      continue;
    }

    if (barcode) seenBarcodes.set(barcode, rowNumber);
    if (sku) seenSkus.set(sku.toLowerCase(), rowNumber);

    let categoryName: string | null = null;
    if (categoryText) {
      const key = categoryText.toLowerCase();
      categoryName = context.existingCategories.get(key) ?? newCategories.get(key) ?? categoryText;
      if (!context.existingCategories.has(key) && !newCategories.has(key)) {
        newCategories.set(key, categoryText);
      }
    }

    rows.push({
      rowNumber,
      name: parsed.data.name,
      barcode,
      sku,
      categoryName,
      priceCents: parsed.data.price,
      costCents: parsed.data.cost,
      minStock: parsed.data.minStock,
      initialStock: parsed.data.initialStock,
    });
  }

  return { ok: true, rows, errors, newCategories: [...newCategories.values()] };
}
