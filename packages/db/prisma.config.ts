import { config } from "dotenv";
import { defineConfig } from "prisma/config";

// One source of truth for DB URLs in local dev: apps/web/.env.local.
// On CI/hosting the variables come from the real environment instead.
config({ path: "../../apps/web/.env.local", quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // CLI commands (db push, migrate) need Neon's direct, non-pooled connection.
    // `?? ""` keeps `prisma generate` working when no DB is configured yet.
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? "",
  },
});
