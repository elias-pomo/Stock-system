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
