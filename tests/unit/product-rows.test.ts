import { describe, expect, it } from "vitest";

import { parseProductRows } from "@/server/import/product-rows";

const HEADER = [
  "Nombre",
  "Código de barras",
  "Código interno",
  "Categoría",
  "Precio",
  "Costo",
  "Stock mínimo",
];

const emptyContext = () => ({
  usedBarcodes: new Set<string>(),
  usedSkus: new Set<string>(),
  existingCategories: new Map<string, string>(),
});

describe("parseProductRows", () => {
  it("lee filas válidas y convierte montos a centavos", () => {
    const result = parseProductRows(
      [HEADER, ["Alfajor", 7790001, null, "Golosinas", 500.5, "300", 5]],
      emptyContext(),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.errors).toHaveLength(0);
    expect(result.rows[0]).toMatchObject({
      rowNumber: 2,
      name: "Alfajor",
      barcode: "7790001",
      categoryName: "Golosinas",
      priceCents: 50050,
      costCents: 30000,
      minStock: 5,
    });
    expect(result.newCategories).toEqual(["Golosinas"]);
  });

  it("informa las filas con error sin frenar las correctas", () => {
    const result = parseProductRows(
      [
        HEADER,
        ["Bueno 1", null, null, null, 100, null, null],
        ["", null, null, null, 100, null, null],
        ["Precio malo", null, null, null, "abc", null, null],
        ["Bueno 2", null, null, null, "1.200,50", null, null],
      ],
      emptyContext(),
    );
    if (!result.ok) throw new Error(result.fileError);
    expect(result.rows.map((r) => r.name)).toEqual(["Bueno 1", "Bueno 2"]);
    expect(result.errors.map((e) => e.rowNumber)).toEqual([3, 4]);
    expect(result.errors[1]?.messages[0]).toMatch(/El precio no es un monto válido/);
  });

  it("detecta códigos repetidos en el archivo y ya existentes en el negocio", () => {
    const context = emptyContext();
    context.usedBarcodes.add("111");
    context.usedSkus.add("abc-1");
    const result = parseProductRows(
      [
        HEADER,
        ["Existe", "111", null, null, 10, null, null],
        ["Primero", "222", null, null, 10, null, null],
        ["Repetido", "222", null, null, 10, null, null],
        ["SKU existe", null, "ABC-1", null, 10, null, null],
      ],
      context,
    );
    if (!result.ok) throw new Error(result.fileError);
    expect(result.rows.map((r) => r.name)).toEqual(["Primero"]);
    expect(result.errors.map((e) => e.messages[0])).toEqual([
      "El código de barras 111 ya existe en tu negocio.",
      "El código de barras 222 está repetido en el archivo (fila 3).",
      "El código interno ABC-1 ya existe en tu negocio.",
    ]);
  });

  it("reutiliza categorías existentes sin importar mayúsculas", () => {
    const context = emptyContext();
    context.existingCategories.set("bebidas", "Bebidas");
    const result = parseProductRows(
      [HEADER, ["Agua", null, null, "BEBIDAS", 10, null, null]],
      context,
    );
    if (!result.ok) throw new Error(result.fileError);
    expect(result.rows[0]?.categoryName).toBe("Bebidas");
    expect(result.newCategories).toEqual([]);
  });

  it("acepta encabezados con asterisco, sin acentos o en otro orden", () => {
    const result = parseProductRows(
      [
        ["Precio*", "nombre*", "Categoria"],
        [99, "Chicle", "Golosinas"],
      ],
      emptyContext(),
    );
    if (!result.ok) throw new Error(result.fileError);
    expect(result.rows[0]).toMatchObject({ name: "Chicle", priceCents: 9900 });
  });

  it("rechaza el archivo si faltan columnas obligatorias", () => {
    const result = parseProductRows(
      [
        ["Nombre", "Costo"],
        ["X", 1],
      ],
      emptyContext(),
    );
    expect(result).toEqual({
      ok: false,
      fileError: "Faltan columnas obligatorias: Precio. Usá la plantilla descargable.",
    });
  });

  it("rechaza un archivo sin productos", () => {
    const result = parseProductRows([HEADER, [null, null]], emptyContext());
    expect(result.ok).toBe(false);
  });
});
