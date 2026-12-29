import { defineConfig } from "@playwright/test";

const DB = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/awf_test";
if (!/test/.test(new URL(DB).pathname)) throw new Error("TEST_DATABASE_URL debe apuntar a una base de datos de pruebas: se vacía en cada ejecución.");
const env = { DATABASE_URL: DB, DIRECT_DATABASE_URL: DB, ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"), APP_URL: "http://localhost:3100", SITES_BASE_DOMAIN: "localhost:3100", CRON_SECRET: "test", ANTHROPIC_BASE_URL: "http://127.0.0.1:4010", ANTHROPIC_API_KEY: "" };

export default defineConfig({
  testDir: "tests/e2e", timeout: 180_000, workers: 1, expect: { timeout: 20_000 },
  use: { actionTimeout: 15_000, baseURL: "http://localhost:3100", locale: "es-ES", timezoneId: "Europe/Madrid", launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined } },
  webServer: [
    { command: "npx prisma migrate deploy && npx tsx tests/e2e/fake-ai-server.ts", port: 4010, env, reuseExistingServer: !process.env.CI },
    { command: "npm run build && NODE_OPTIONS=\"--import ./tests/e2e/fake-photos-preload.mjs\" npx next start -p 3100", port: 3100, env, timeout: 240_000, reuseExistingServer: !process.env.CI },
  ],
});
