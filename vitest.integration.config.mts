import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Pruebas contra una base PostgreSQL real (DATABASE_URL). En el CI es una base temporal.
// Cada prueba crea sus datos con un sufijo aleatorio y los borra al terminar.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.ts"],
    setupFiles: ["dotenv/config"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
