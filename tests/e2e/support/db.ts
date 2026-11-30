import "dotenv/config";

import { randomUUID } from "node:crypto";

import { hashPassword } from "better-auth/crypto";
import { Client } from "pg";

import { E2E_CATALOG, E2E_DOMAIN, E2E_HAWKEN, E2E_POS } from "./constants";

// Playwright carga estos archivos como CommonJS y el cliente de Prisma 7 es ESM:
// por eso la preparación de datos usa `pg` con SQL directo.

async function withClient<T>(work: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

export async function cleanupE2eData() {
  await withClient(async (client) => {
    const businessIds = `SELECT id FROM business WHERE slug LIKE 'e2e-%'`;
    const userIds = `SELECT id FROM "user" WHERE "businessId" IN (${businessIds}) OR email LIKE $1`;
    const pattern = [`%@${E2E_DOMAIN}`];
    await client.query("BEGIN");
    await client.query(
      `DELETE FROM audit_log WHERE "businessId" IN (${businessIds}) OR "userId" IN (${userIds})`,
      pattern,
    );
    await client.query(`DELETE FROM stock_movement WHERE "businessId" IN (${businessIds})`);
    await client.query(`DELETE FROM cash_movement WHERE "businessId" IN (${businessIds})`);
    const saleIds = `SELECT id FROM sale WHERE "businessId" IN (${businessIds})`;
    await client.query(`DELETE FROM payment WHERE "saleId" IN (${saleIds})`);
    await client.query(`DELETE FROM sale_item WHERE "saleId" IN (${saleIds})`);
    await client.query(`DELETE FROM sale WHERE "businessId" IN (${businessIds})`);
    await client.query(`DELETE FROM cash_session WHERE "businessId" IN (${businessIds})`);
    await client.query(
      `DELETE FROM purchase_item WHERE "purchaseId" IN (SELECT id FROM purchase WHERE "businessId" IN (${businessIds}))`,
    );
    await client.query(`DELETE FROM purchase WHERE "businessId" IN (${businessIds})`);
    await client.query(`DELETE FROM supplier WHERE "businessId" IN (${businessIds})`);
    await client.query(`DELETE FROM price_change WHERE "businessId" IN (${businessIds})`);
    await client.query(`DELETE FROM product WHERE "businessId" IN (${businessIds})`);
    await client.query(`DELETE FROM category WHERE "businessId" IN (${businessIds})`);
    await client.query(`DELETE FROM session WHERE "userId" IN (${userIds})`, pattern);
    await client.query(`DELETE FROM account WHERE "userId" IN (${userIds})`, pattern);
    await client.query(`DELETE FROM "user" WHERE id IN (${userIds})`, pattern);
    await client.query(`DELETE FROM branch WHERE "businessId" IN (${businessIds})`);
    await client.query(`DELETE FROM business WHERE slug LIKE 'e2e-%'`);
    await client.query(`DELETE FROM "rateLimit"`);
    await client.query("COMMIT");
  });
}

async function insertUser(
  client: Client,
  user: { name: string; email: string; password: string },
  role: "SUPERADMIN" | "ADMIN" | "SELLER",
  businessId: string | null,
) {
  const userId = randomUUID();
  await client.query(
    `INSERT INTO "user" (id, name, email, "emailVerified", role, "businessId", "updatedAt")
     VALUES ($1, $2, $3, true, $4, $5, now())`,
    [userId, user.name, user.email, role, businessId],
  );
  await client.query(
    `INSERT INTO account (id, "accountId", "providerId", "userId", password, "updatedAt")
     VALUES ($1, $2, 'credential', $2, $3, now())`,
    [randomUUID(), userId, await hashPassword(user.password)],
  );
  return userId;
}

async function insertBusiness(client: Client, name: string, slug: string) {
  const businessId = randomUUID();
  const branchId = randomUUID();
  await client.query(
    `INSERT INTO business (id, name, slug, settings, "updatedAt")
     VALUES ($1, $2, $3, '{}', now())`,
    [businessId, name, slug],
  );
  await client.query(
    `INSERT INTO branch (id, "businessId", name, "isDefault", "updatedAt")
     VALUES ($1, $2, 'Principal', true, now())`,
    [branchId, businessId],
  );
  return { businessId, branchId };
}

/** Crea el Hawken de prueba, el negocio del catálogo y el negocio de la caja. */
export async function createE2eFixtures() {
  await cleanupE2eData();
  await withClient(async (client) => {
    await client.query("BEGIN");
    await insertUser(client, E2E_HAWKEN, "SUPERADMIN", null);
    const catalog = await insertBusiness(client, "Catálogo E2E", E2E_CATALOG.slug);
    await insertUser(client, E2E_CATALOG.admin, "ADMIN", catalog.businessId);
    await insertUser(client, E2E_CATALOG.seller, "SELLER", catalog.businessId);

    const pos = await insertBusiness(client, "Caja E2E", E2E_POS.slug);
    const sellerId = await insertUser(client, E2E_POS.seller, "SELLER", pos.businessId);
    for (const product of E2E_POS.products) {
      const productId = randomUUID();
      await client.query(
        `INSERT INTO product (id, "businessId", name, barcode, "priceCents", "costCents", stock, "updatedAt")
         VALUES ($1, $2, $3, $4, $5, 0, 50, now())`,
        [productId, pos.businessId, product.name, product.barcode, product.priceCents],
      );
      // El stock entra con su movimiento, como en la app (regla 3).
      await client.query(
        `INSERT INTO stock_movement (id, "businessId", "branchId", "productId", type, quantity, "stockAfter", "userId")
         VALUES ($1, $2, $3, $4, 'INITIAL', 50, 50, $5)`,
        [randomUUID(), pos.businessId, pos.branchId, productId, sellerId],
      );
    }
    await client.query("COMMIT");
  });
}
