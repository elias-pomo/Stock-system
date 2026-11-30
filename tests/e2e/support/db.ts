import "dotenv/config";

import { randomUUID } from "node:crypto";

import { hashPassword } from "better-auth/crypto";
import { Client } from "pg";

import { E2E_DOMAIN, E2E_HAWKEN } from "./constants";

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

export async function createE2eHawken() {
  await cleanupE2eData();
  const passwordHash = await hashPassword(E2E_HAWKEN.password);
  await withClient(async (client) => {
    const userId = randomUUID();
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO "user" (id, name, email, "emailVerified", role, "updatedAt")
       VALUES ($1, $2, $3, true, 'SUPERADMIN', now())`,
      [userId, E2E_HAWKEN.name, E2E_HAWKEN.email],
    );
    await client.query(
      `INSERT INTO account (id, "accountId", "providerId", "userId", password, "updatedAt")
       VALUES ($1, $2, 'credential', $2, $3, now())`,
      [randomUUID(), userId, passwordHash],
    );
    await client.query("COMMIT");
  });
}
