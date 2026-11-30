import "server-only";

import writeExcelFile from "write-excel-file/node";

import { MAX_IMPORT_ROWS, TEMPLATE_COLUMNS } from "./product-rows";

const INSTRUCTIONS = [
  "Cómo completar la plantilla",
  "",
  "1. Cargá un producto por fila en la hoja Productos, debajo de los títulos. No cambies los títulos.",
  "2. Nombre y Precio son obligatorios. El resto de las columnas es opcional.",
  "3. Precio y Costo van en pesos, con IVA incluido. Podés escribir 1234,50 o 1234.50.",
  "4. Código de barras y Código interno no se pueden repetir dentro de tu negocio. Si dejás vacío el Código interno, se asigna solo el siguiente (00001, 00002…).",
  "5. Si la Categoría no existe, se crea sola al importar.",
  "6. Stock inicial es la cantidad que tenés hoy. Si lo dejás vacío, el producto arranca en 0.",
  `7. Máximo ${MAX_IMPORT_ROWS} productos por archivo.`,
  "",
  "Al subir el archivo vas a ver una vista previa con los errores por fila antes de confirmar.",
];

/** Genera la plantilla .xlsx descargable para importar productos. */
export async function buildProductTemplate(): Promise<Buffer> {
  const header = TEMPLATE_COLUMNS.map((column) => ({
    value: column.required ? `${column.header}*` : column.header,
    fontWeight: "bold" as const,
    backgroundColor: "#EEF0FF",
  }));
  const codeColumn = TEMPLATE_COLUMNS.map((column) =>
    column.key === "barcode" || column.key === "sku" ? { width: 20 } : { width: 16 },
  );
  codeColumn[0] = { width: 36 };

  return writeExcelFile([
    { data: [header], sheet: "Productos", columns: codeColumn, stickyRowsCount: 1 },
    {
      data: INSTRUCTIONS.map((line, i) => [
        i === 0 ? { value: line, fontWeight: "bold" as const } : line,
      ]),
      sheet: "Instrucciones",
      columns: [{ width: 100 }],
    },
  ]).toBuffer();
}
