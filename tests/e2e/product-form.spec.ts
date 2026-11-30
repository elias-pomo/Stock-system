import { expect, test, type Page } from "@playwright/test";

import { E2E_CATALOG } from "./support/constants";

// Formulario de alta: código automático, Enter del lector, categoría rápida, ganancia,
// "Crear y cargar otro" y aviso de código de barras repetido.

test.describe.configure({ mode: "serial" });

const suffix = Date.now().toString(36);
const categoryName = `Categoría E2E ${suffix}`;
const barcode = `779${Date.now().toString().slice(-9)}`;

async function loginAdmin(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(E2E_CATALOG.admin.email);
  await page.getByLabel("Contraseña").fill(E2E_CATALOG.admin.password);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

function productForm(page: Page) {
  return page
    .locator("form")
    .filter({ has: page.getByRole("button", { name: "Crear y cargar otro" }) });
}

test("carga rápida de productos", async ({ page }) => {
  await loginAdmin(page);
  await page.goto("/admin/productos/nuevo");
  const form = productForm(page);

  // El código interno viene sugerido con 5 dígitos.
  await expect(form.getByLabel("Código interno")).toHaveValue(/^\d{5}$/);

  // El Enter del lector pasa al campo siguiente y no guarda.
  await form.getByLabel("Nombre").fill(`Galletitas E2E ${suffix}`);
  await form.getByLabel("Código de barras").fill(barcode);
  await form.getByLabel("Código de barras").press("Enter");
  await expect(form.getByLabel("Código interno")).toBeFocused();
  await expect(page).toHaveURL(/\/admin\/productos\/nuevo$/);

  // Categoría nueva sin salir del formulario.
  const category = form.getByRole("combobox", { name: "Categoría" });
  await category.fill(categoryName);
  await page.getByRole("option", { name: `Crear «${categoryName}»` }).click();
  await expect(category).toHaveValue(categoryName);

  // El precio se calcula con el costo y el % de ganancia.
  await form.getByLabel("Costo ($)").fill("1000");
  await form.getByLabel("Ganancia (%)").fill("50");
  await expect(form.getByLabel("Precio de venta ($)")).toHaveValue("1500");
  await expect(form.getByText(/Ganás .*500,00/)).toBeVisible();

  // "Crear y cargar otro" guarda, limpia el formulario y mantiene la categoría.
  await form.getByRole("button", { name: "Crear y cargar otro" }).click();
  await expect(form.getByRole("status").filter({ hasText: "Se creó" })).toContainText(
    /con el código \d{5}/,
  );
  await expect(form.getByLabel("Nombre")).toHaveValue("");
  await expect(form.getByLabel("Nombre")).toBeFocused();
  await expect(category).toHaveValue(categoryName);

  // El código de barras repetido se avisa al salir del campo.
  await form.getByLabel("Código de barras").fill(barcode);
  await form.getByLabel("Código de barras").blur();
  await expect(form.getByText(`Este código ya es de "Galletitas E2E ${suffix}"`)).toBeVisible();
});
