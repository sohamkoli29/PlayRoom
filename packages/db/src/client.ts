import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client.ts";

function createClient() {
  // Runtime uses Neon's pooled connection string. Nothing connects until the first
  // query, and idle connections close after 10 s so Neon can scale to zero
  // (it suspends after 5 minutes with no open connection).
  const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL,
    max: 5,
    idleTimeoutMillis: 10_000,
    // A suspended Neon compute takes a few seconds to wake.
    connectionTimeoutMillis: 15_000,
  });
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
