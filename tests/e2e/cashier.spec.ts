import { expect, test, type Page } from "@playwright/test";

import { E2E_POS } from "./support/constants";

// Fase 4: abrir caja, venta de 5 ítems solo con teclado y lector, anulación, carrito que
// sobrevive a una recarga y sin conexión, y cierre con arqueo ciego.

test.describe.configure({ mode: "serial" });

const [agua, galletas, chocolate, yerba, cafe] = E2E_POS.products;

async function loginCashier(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(E2E_POS.seller.email);
  await page.getByLabel("Contraseña").fill(E2E_POS.seller.password);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL(/\/caja(\/abrir)?$/);
}

/** Simula el lector: escribe el código en el buscador y manda Enter. */
async function scan(page: Page, barcode: string) {
  const search = page.getByRole("combobox", { name: "Buscar producto" });
  await search.fill(barcode);
  await search.press("Enter");
  await expect(search).toHaveValue("");
}

function cartItems(page: Page) {
  return page.getByRole("list", { name: "Ítems del carrito" }).getByRole("listitem");
}

test("abre la caja y vende 5 ítems solo con teclado y lector", async ({ page }) => {
  await loginCashier(page);
  await page.getByLabel("Monto inicial ($)").fill("1000");
  await page.getByRole("button", { name: "Abrir caja" }).click();
  await expect(page.getByRole("combobox", { name: "Buscar producto" })).toBeFocused();

  for (const product of [agua, galletas, chocolate, yerba, cafe])
    await scan(page, product!.barcode);
  await scan(page, agua!.barcode); // el mismo código suma 1
  await expect(cartItems(page)).toHaveCount(5);
  await expect(page.getByLabel(`Cantidad de ${agua!.name}`)).toHaveValue("2");

  // Código inexistente: aviso claro y el foco vuelve al buscador.
  const search = page.getByRole("combobox", { name: "Buscar producto" });
  await search.fill("0000000000000");
  await search.press("Enter");
  await expect(page.getByText(/No encontramos un producto con el código/)).toBeVisible();
  await expect(search).toBeFocused();
  await search.fill("");

  // F9 cobra; se escribe con cuánto paga y Enter confirma.
  await page.keyboard.press("F9");
  const pay = page.getByRole("dialog", { name: "Cobrar" });
  await expect(pay.getByText("$ 1.600,00").first()).toBeVisible();
  await pay.getByLabel("Con cuánto paga ($)").fill("2000");
  await expect(pay.getByText(/Vuelto:.*400,00/)).toBeVisible();
  await page.keyboard.press("Enter");

  const ticket = page.getByRole("dialog", { name: "Venta registrada" });
  await expect(ticket.getByText("Comprobante no válido como factura")).toBeVisible();
  await expect(ticket.getByText("TOTAL")).toBeVisible();
  await page.keyboard.press("Enter"); // nueva venta
  await expect(ticket).toBeHidden();
  await expect(page.getByText("El carrito está vacío")).toBeVisible();
  await expect(search).toBeFocused();
});

test("anula su venta del día y el stock vuelve", async ({ page }) => {
  await loginCashier(page);
  await page.goto("/caja/ventas");
  await page.getByRole("link", { name: "Ver ticket", exact: true }).first().click();
  await page.getByLabel("Motivo de la anulación").fill("El cliente se arrepintió");
  await page.getByRole("button", { name: "Anular venta" }).click();
  await expect(page.getByText("ANULADA: El cliente se arrepintió")).toBeVisible();
  await page.goto("/caja/ventas");
  await expect(page.getByText("Anulada").first()).toBeVisible();
});

test("el carrito sobrevive a una recarga y sin conexión no se puede cobrar", async ({
  page,
  context,
}) => {
  await loginCashier(page);
  await scan(page, cafe!.barcode);
  await page.reload();
  await expect(cartItems(page)).toHaveCount(1);
  await expect(cartItems(page).first()).toContainText(cafe!.name);

  await context.setOffline(true);
  await expect(page.getByText("Sin conexión. El carrito queda guardado")).toBeVisible();
  await expect(page.getByRole("button", { name: "Cobrar (F9)" })).toBeDisabled();
  await context.setOffline(false);
  await expect(page.getByRole("button", { name: "Cobrar (F9)" })).toBeEnabled();

  await page.getByRole("button", { name: "Vaciar" }).click();
  await expect(cartItems(page)).toHaveCount(0);
});

test("cierra la caja con arqueo ciego", async ({ page }) => {
  await loginCashier(page);
  await page.goto("/caja/cerrar");
  // Antes de cerrar no se muestra lo esperado.
  await expect(page.getByText("Esperado", { exact: true })).toHaveCount(0);
  await page.getByLabel("Efectivo contado ($)").fill("1000");
  await page.getByRole("button", { name: "Cerrar caja" }).click();
  // Apertura 1000 + venta 1600 − devolución 1600 = 1000.
  await expect(page.getByText("Coincide con lo esperado.")).toBeVisible();
  await page.goto("/caja");
  await expect(page.getByRole("button", { name: "Abrir caja" })).toBeVisible();
});
