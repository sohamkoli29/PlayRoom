import { config } from "dotenv";
import { fileURLToPath } from "node:url";

// Seed runs as its own process; load local dev env the same way prisma.config.ts does.
config({
  path: fileURLToPath(new URL("../../../apps/web/.env.local", import.meta.url)),
  quiet: true,
});
