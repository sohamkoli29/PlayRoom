import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client.ts";

function createClient() {
  // Runtime uses Neon's pooled connection string.
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  return new PrismaClient({
    adapter,
    // Neon scales to zero; waking it can take a few seconds, longer than
    // Prisma's 2 s default wait to open a transaction.
    transactionOptions: { maxWait: 10_000, timeout: 15_000 },
  });
}

// Reuse one client across hot reloads in dev so connections don't pile up.
const globalForPrisma = globalThis as unknown as {
  prisma?: ReturnType<typeof createClient>;
};

export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
