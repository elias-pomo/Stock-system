import { expect, test, type Page } from "@playwright/test";

import { E2E_DOMAIN, E2E_HAWKEN } from "./support/constants";

// Flujo de la Fase 1: Hawken crea un negocio y su admin; el admin crea un vendedor;
// el vendedor no entra a rutas de admin; un negocio suspendido no puede ingresar.

const suffix = Date.now().toString(36);
const business = { name: `Negocio E2E ${suffix}`, slug: `e2e-${suffix}` };
const admin = {
  name: "Admin E2E",
  email: `admin-${suffix}@${E2E_DOMAIN}`,
  password: "clave-admin-e2e",
};
const seller = {
  name: "Vendedor E2E",
  email: `vendedor-${suffix}@${E2E_DOMAIN}`,
  password: "clave-vendedor-e2e",
};

test.describe.configure({ mode: "serial" });

async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Ingresar" }).click();
}

/**
 * Next.js guarda ocultas las pantallas anteriores (para volver rápido),
 * así que cada búsqueda se limita al formulario visible que corresponde.
 */
function formWithButton(page: Page, buttonName: string) {
  return page.locator("form").filter({ has: page.getByRole("button", { name: buttonName }) });
}

test("un email que no existe muestra error y no queda ingresando", async ({ page }) => {
  await login(page, `noexiste-${suffix}@${E2E_DOMAIN}`, "una-clave-cualquiera");
  await expect(page.getByText("El email o la contraseña no son correctos.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Ingresar" })).toBeEnabled();
});

async function logout(page: Page) {
  await page.getByRole("button", { name: "Salir" }).click();
  await expect(page).toHaveURL(/\/login$/);
}

test("una ruta protegida sin sesión manda a ingresar", async ({ page }) => {
  await page.goto("/admin/usuarios");
  await expect(page).toHaveURL(/\/login$/);
});

test("Hawken crea un negocio con su admin", async ({ page }) => {
  await login(page, E2E_HAWKEN.email, E2E_HAWKEN.password);
  await expect(page).toHaveURL(/\/plataforma$/);
  await expect(page.getByText("Nuevo negocio")).toBeVisible();

  const form = formWithButton(page, "Crear negocio");
  await form.getByLabel("Nombre del negocio").fill(business.name);
  await form.getByLabel("Identificador").fill(business.slug);
  await form.getByLabel("Nombre", { exact: true }).fill(admin.name);
  await form.getByLabel("Email").fill(admin.email);
  await form.getByLabel("Contraseña inicial").fill(admin.password);
  await form.getByRole("button", { name: "Crear negocio" }).click();

  await expect(page.getByRole("status")).toContainText(admin.email);
  await expect(page.getByRole("cell", { name: business.slug })).toBeVisible();
  await logout(page);
});

test("el admin ingresa y crea un vendedor", async ({ page }) => {
  await login(page, admin.email, admin.password);
  await expect(page).toHaveURL(/\/admin$/);
  await page.getByRole("link", { name: "Usuarios" }).click();
  await expect(page.getByText("Nuevo vendedor")).toBeVisible();

  const form = formWithButton(page, "Crear vendedor");
  await form.getByLabel("Nombre").fill(seller.name);
  await form.getByLabel("Email").fill(seller.email);
  await form.getByLabel("Contraseña inicial").fill(seller.password);
  await form.getByRole("button", { name: "Crear vendedor" }).click();

  await expect(page.getByRole("status")).toContainText(seller.email);
  await expect(page.getByText(seller.email, { exact: true })).toBeVisible();
  await logout(page);
});

test("el vendedor no puede entrar a una ruta de admin", async ({ page }) => {
  await login(page, seller.email, seller.password);
  await expect(page).toHaveURL(/\/stock\/consulta$/);
  await expect(page.getByRole("link", { name: "Usuarios" })).toHaveCount(0);

  await page.goto("/admin/usuarios");
  await expect(page).toHaveURL(/\/sin-permiso$/);
  await expect(page.getByRole("heading", { name: "Sin permiso" })).toBeVisible();

  await page.goto("/plataforma");
  await expect(page).toHaveURL(/\/sin-permiso$/);
});

test("un negocio suspendido no puede ingresar", async ({ page }) => {
  await login(page, E2E_HAWKEN.email, E2E_HAWKEN.password);
  await expect(page).toHaveURL(/\/plataforma$/);
  await expect(page.getByRole("cell", { name: business.slug })).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("row", { name: new RegExp(business.slug) })
    .getByRole("button", { name: "Suspender" })
    .click();
  await expect(
    page.getByRole("row", { name: new RegExp(business.slug) }).getByText("Suspendido"),
  ).toBeVisible();
  await logout(page);

  await login(page, seller.email, seller.password);
  const message = page.getByText(/El negocio está suspendido/);
  await expect(message).toBeVisible();
  await expect(message).toContainText("Hawken");
  await expect(page).toHaveURL(/\/login$/);
});
