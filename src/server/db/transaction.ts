import "server-only";

import type { Prisma } from "@/generated/prisma/client";

import { prisma } from "./client";

/** Corre varias operaciones en una sola transacción: o se guardan todas o ninguna. */
export function inTransaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return prisma.$transaction(work);
}
