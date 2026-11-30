import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { expect, test, type Page } from "@playwright/test";
import writeExcelFile from "write-excel-file/node";

import { E2E_CATALOG } from "./support/constants";

// Fase 2: importar 500 productos desde la plantilla, con filas con error que no frenan a las
// correctas; el vendedor ve precio y stock pero nunca el costo.

test.describe.configure({ mode: "serial" });

const VALID_ROWS = 500;
const SECRET_COST = "4321,99"; // costo fácil de buscar en la respuesta del servidor

async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).not.toHaveURL(/\/login$/);
}

async function buildImportFile(): Promise<string> {
  const header = [
    "Nombre*",
    "Código de barras",
    "Código interno",
    "Categoría",
    "Precio*",
    "Costo",
    "Stock mínimo",
  ];
  const rows = Array.from({ length: VALID_ROWS }, (_, i) => [
    `Producto importado ${String(i + 1).padStart(3, "0")}`,
    String(7790100000000 + i),
    null,
    i % 2 === 0 ? "Golosinas E2E" : "Bebidas E2E",
    1000 + i,
    i === 0 ? SECRET_COST : 500,
    5,
  ]);
  const invalid = [
    ["", null, null, null, 100, null, null], // sin nombre
    ["Precio inválido", null, null, null, "mil pesos", null, null],
    ["Código repetido", "7790100000000", null, null, 100, null, null],
  ];
  const buffer = await writeExcelFile([header, ...rows, ...invalid]).toBuffer();
  const dir = await mkdtemp(path.join(tmpdir(), "e2e-import-"));
  const file = path.join(dir, "productos.xlsx");
  await writeFile(file, buffer);
  return file;
}

test("el admin descarga la plantilla", async ({ page }) => {
  await login(page, E2E_CATALOG.admin.email, E2E_CATALOG.admin.password);
  const response = await page.request.get("/admin/productos/importar/plantilla");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("spreadsheetml");
});

test("importa 500 productos e informa las filas con error sin frenar las correctas", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const file = await buildImportFile();
  await login(page, E2E_CATALOG.admin.email, E2E_CATALOG.admin.password);
  await page.goto("/admin/productos/importar");

  await page.getByLabel("Archivo .xlsx").setInputFiles(file);
  await page.getByRole("button", { name: "Ver vista previa" }).click();

  await expect(page.getByText(`${VALID_ROWS} filas correctas`)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("3 filas con error")).toBeVisible();
  const errors = page.getByRole("table", { name: "Filas con error" });
  await expect(errors).toContainText("El nombre del producto debe tener al menos 2 letras.");
  await expect(errors).toContainText("El precio no es un monto válido");
  await expect(errors).toContainText("está repetido en el archivo (fila 2)");

  await page.getByRole("button", { name: `Importar ${VALID_ROWS} productos` }).click();
  await expect(page.getByRole("status")).toContainText(`se importaron ${VALID_ROWS} productos`, {
    timeout: 60_000,
  });

  await page.goto("/admin/productos?q=Producto importado 001");
  await expect(page.getByRole("link", { name: "Producto importado 001" })).toBeVisible();
  await expect(page.getByText("$ 4.321,99")).toBeVisible();
});

test("importar de nuevo el mismo archivo no duplica productos", async ({ page }) => {
  const file = await buildImportFile();
  await login(page, E2E_CATALOG.admin.email, E2E_CATALOG.admin.password);
  await page.goto("/admin/productos/importar");
  await page.getByLabel("Archivo .xlsx").setInputFiles(file);
  await page.getByRole("button", { name: "Ver vista previa" }).click();
  await expect(page.getByText("0 filas correctas")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: /^Importar \d+/ })).toHaveCount(0);
});

test("el vendedor ve precio y stock pero no el costo, ni en pantalla ni en la respuesta", async ({
  page,
}) => {
  await login(page, E2E_CATALOG.seller.email, E2E_CATALOG.seller.password);
  await expect(page).toHaveURL(/\/stock\/consulta$/);

  const response = await page.goto("/stock/consulta?q=Producto importado 001");
  const html = (await response?.text()) ?? "";
  await expect(page.getByText("Producto importado 001")).toBeVisible();
  await expect(page.getByText("$ 1.000,00")).toBeVisible();
  await expect(page.getByText(/costo/i)).toHaveCount(0);
  expect(html).not.toContain("432199");
  expect(html).not.toContain("4.321,99");
  expect(html).not.toContain("costCents");

  await page.goto("/admin/productos");
  await expect(page).toHaveURL(/\/sin-permiso$/);
});
