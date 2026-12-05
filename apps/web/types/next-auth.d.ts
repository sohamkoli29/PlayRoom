import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      name: string | null;
      email: string;
      image: string | null;
    } & DefaultSession["user"];
  }

  // Extra column on our User table, returned by the Prisma adapter.
  interface User {
    displayName?: string | null;
  }
}

