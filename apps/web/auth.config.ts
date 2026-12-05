import type { NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";

// Shared config with no database access, so proxy.ts can verify the JWT
// without loading Prisma. lib/auth.ts adds the adapter and DB-backed callbacks.
export const authConfig = {
  // Reads AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET from the environment.
  providers: [Google],
  session: { strategy: "jwt" },
  pages: { signIn: "/login", error: "/login" },
  callbacks: {
    session({ session, token }) {
      session.user = {
        ...session.user,
        id: token.sub ?? "",
        name: token.name ?? null,
        email: token.email ?? "",
        image: token.picture ?? null,
      };
      return session;
    },
  },
} satisfies NextAuthConfig;
