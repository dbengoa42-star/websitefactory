import path from "node:path";
import { defineConfig } from "vitest/config";

const root = import.meta.dirname;
const DB = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/awf_test";
if (!/test/.test(new URL(DB).pathname)) throw new Error("TEST_DATABASE_URL debe apuntar a una base de datos de pruebas: se vacía en cada ejecución.");

export default defineConfig({
  resolve: { alias: { "server-only": path.join(root, "tests/empty.ts"), "@": path.join(root, "src") } },
  test: {
    include: ["tests/**/*.test.ts"], globalSetup: "tests/global-setup.ts", fileParallelism: false, testTimeout: 60_000,
    env: { DATABASE_URL: DB, ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"), APP_URL: "http://localhost:3000", SITES_BASE_DOMAIN: "localhost:3000", AWF_WORKER: "1", CRON_SECRET: "test" },
  },
});
