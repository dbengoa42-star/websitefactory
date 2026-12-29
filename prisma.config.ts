import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // `prisma generate` runs at install time, before DATABASE_URL exists. Migrations fail clearly if it is missing.
  // DIRECT_DATABASE_URL lets migrations bypass a connection pooler.
  datasource: { url: process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL || "" },
});
