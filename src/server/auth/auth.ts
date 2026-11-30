import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";

import { prisma } from "@/server/db/client";

export const auth = betterAuth({
  appName: "[NOMBRE]",
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    autoSignIn: false,
    minPasswordLength: 8,
  },
  user: {
    additionalFields: {
      role: { type: ["SUPERADMIN", "ADMIN", "SELLER"], required: true, input: false },
      businessId: { type: "string", required: false, input: false },
      active: { type: "boolean", required: true, defaultValue: true, input: false },
    },
  },
  rateLimit: { enabled: true, storage: "database" },
  plugins: [nextCookies()],
});
