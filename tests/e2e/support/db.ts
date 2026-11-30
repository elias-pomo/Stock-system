import "dotenv/config";

import { randomUUID } from "node:crypto";

import { hashPassword } from "better-auth/crypto";
import { Client } from "pg";

import { E2E_CATALOG, E2E_DOMAIN, E2E_HAWKEN } from "./constants";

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
}

/** Crea el Hawken de prueba y un negocio con admin y vendedor para las pruebas del catálogo. */
export async function createE2eFixtures() {
  await cleanupE2eData();
  await withClient(async (client) => {
    await client.query("BEGIN");
    await insertUser(client, E2E_HAWKEN, "SUPERADMIN", null);
    const businessId = randomUUID();
    await client.query(
      `INSERT INTO business (id, name, slug, settings, "updatedAt")
       VALUES ($1, 'Catálogo E2E', $2, '{}', now())`,
      [businessId, E2E_CATALOG.slug],
    );
    await client.query(
      `INSERT INTO branch (id, "businessId", name, "isDefault", "updatedAt")
       VALUES ($1, $2, 'Principal', true, now())`,
      [randomUUID(), businessId],
    );
    await insertUser(client, E2E_CATALOG.admin, "ADMIN", businessId);
    await insertUser(client, E2E_CATALOG.seller, "SELLER", businessId);
    await client.query("COMMIT");
  });
}
