import { expect, test, type Page } from "@playwright/test";

import { E2E_CATALOG } from "./support/constants";

// Fase 3: alta con stock inicial, proveedor, compra que suma stock y costo, ajuste con motivo
// y alerta de stock mínimo en el inicio del admin.

test.describe.configure({ mode: "serial" });

const suffix = Date.now().toString(36);
const productName = `Yerba E2E ${suffix}`;
const supplierName = `Distribuidora E2E ${suffix}`;

async function loginAdmin(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(E2E_CATALOG.admin.email);
  await page.getByLabel("Contraseña").fill(E2E_CATALOG.admin.password);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

function formWithButton(page: Page, buttonName: string) {
  return page.locator("form").filter({ has: page.getByRole("button", { name: buttonName }) });
}

test("alta de producto con stock inicial y mínimo", async ({ page }) => {
  await loginAdmin(page);
  await page.goto("/admin/productos/nuevo");
  const form = formWithButton(page, "Crear producto");
  await form.getByLabel("Nombre").fill(productName);
  await form.getByLabel("Stock inicial").fill("8");
  await form.getByLabel("Stock mínimo").fill("5");
  await form.getByLabel("Precio de venta ($)").fill("3500");
  await form.getByLabel("Costo ($)").fill("2000");
  await form.getByRole("button", { name: "Crear producto" }).click();
  await expect(page.getByRole("status")).toContainText("Producto creado");
  await expect(page.getByText("8", { exact: true }).first()).toBeVisible();
});

test("compra a un proveedor: suma stock y actualiza el costo", async ({ page }) => {
  await loginAdmin(page);
  await page.goto("/admin/proveedores");
  const supplierForm = formWithButton(page, "Crear proveedor");
  await supplierForm.getByLabel("Nombre").fill(supplierName);
  await supplierForm.getByRole("button", { name: "Crear proveedor" }).click();
  await expect(page.getByRole("status")).toContainText(supplierName);

  await page.goto("/admin/compras/nueva");
  await page.getByLabel("Proveedor").selectOption({ label: supplierName });
  await page.getByLabel("Agregar producto").fill(productName);
  await page.getByRole("button", { name: productName }).click();
  await page.getByLabel(`Cantidad de ${productName}`).fill("12");
  await page.getByLabel(`Costo unitario de ${productName}`).fill("2.250,50");
  await page.getByRole("button", { name: "Confirmar compra" }).click();

  await expect(page.getByRole("status")).toContainText("Compra confirmada");
  await expect(page.getByText("$ 27.006,00").first()).toBeVisible();

  await page.goto(`/admin/productos?q=${encodeURIComponent(productName)}`);
  const row = page.getByRole("row", { name: new RegExp(productName) });
  await expect(row).toContainText("$ 2.250,50");
  await expect(row).toContainText("20");
});

test("ajuste con motivo y alerta al cruzar el mínimo", async ({ page }) => {
  await loginAdmin(page);
  await page.goto(`/admin/stock?q=${encodeURIComponent(productName)}`);
  await page.getByRole("button", { name: "Ajustar" }).click();
  const form = page.getByRole("form", { name: `Ajustar stock de ${productName}` });
  await form.getByLabel("Tipo").selectOption("out");
  await form.getByLabel("Cantidad").fill("16");
  await form.getByLabel("Motivo").selectOption("BREAKAGE");
  await form.getByRole("button", { name: "Guardar ajuste" }).click();
  await expect(page.getByText("Ajuste guardado. Stock actual: 4.")).toBeVisible();

  // Quedó en 4 con mínimo 5: aparece como "Bajo" en stock.
  await page.goto(`/admin/stock?q=${encodeURIComponent(productName)}`);
  await expect(page.getByRole("row", { name: new RegExp(productName) })).toContainText("Bajo · 4");

  await page.goto(`/admin/stock/movimientos`);
  await expect(page.getByRole("row", { name: new RegExp(`${productName}.*Ajuste`) })).toContainText(
    "-16",
  );
});
