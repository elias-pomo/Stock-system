/** Datos de prueba de punta a punta: todos usan el dominio @e2e.local o el prefijo e2e-. */
export const E2E_DOMAIN = "e2e.local";

export const E2E_HAWKEN = {
  name: "Hawken E2E",
  email: `hawken@${E2E_DOMAIN}`,
  password: "clave-hawken-e2e",
};

/** Negocio fijo para las pruebas del catálogo (se crea en la preparación global). */
export const E2E_CATALOG = {
  slug: "e2e-catalogo",
  admin: {
    name: "Admin Catálogo",
    email: `admin-catalogo@${E2E_DOMAIN}`,
    password: "clave-admin-cat",
  },
  seller: {
    name: "Vendedor Catálogo",
    email: `vendedor-catalogo@${E2E_DOMAIN}`,
    password: "clave-vendedor-cat",
  },
};

/** Negocio fijo para las pruebas de la caja, con productos con código de barras. */
export const E2E_POS = {
  slug: "e2e-caja",
  seller: {
    name: "Cajera E2E",
    email: `cajera@${E2E_DOMAIN}`,
    password: "clave-cajera-e2e",
  },
  products: [
    { name: "Agua E2E", barcode: "7790000000011", priceCents: 100_00 },
    { name: "Galletas E2E", barcode: "7790000000028", priceCents: 200_00 },
    { name: "Chocolate E2E", barcode: "7790000000035", priceCents: 300_00 },
    { name: "Yerba Caja E2E", barcode: "7790000000042", priceCents: 400_00 },
    { name: "Café E2E", barcode: "7790000000059", priceCents: 500_00 },
  ],
};
