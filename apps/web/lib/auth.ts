import { cache } from "react";
import { redirect } from "next/navigation";
import NextAuth from "next-auth";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { prisma } from "@playroom/db";
import { authConfig } from "@/auth.config";
import { loginPath } from "@/lib/redirects";

export const {
  handlers,
  auth,
  signIn,
  signOut,
  unstable_update: updateSession,
} = NextAuth({
  ...authConfig,
  // With JWT sessions the adapter still saves User and Account rows on first
  // sign-in; sessions themselves live in the signed cookie, not in Neon.
  adapter: PrismaAdapter(prisma),
  callbacks: {
    ...authConfig.callbacks,
    async jwt({ token, user, profile, trigger }) {
      if (user?.id) {
        // Sign-in: prefer the fresh Google profile for name and avatar.
        token.sub = user.id;
        token.name = user.displayName ?? profile?.name ?? user.name ?? null;
        token.picture =
          typeof profile?.picture === "string" ? profile.picture : (user.image ?? null);
      } else if (trigger === "update" && token.sub) {
        // Never trust the update payload (a client can send anything);
        // re-read the saved display name instead.
        const dbUser = await prisma.user.findUnique({
          where: { id: token.sub },
          select: { displayName: true, name: true },
        });
        if (dbUser) token.name = dbUser.displayName ?? dbUser.name;
      }
      return token;
    },
  },
  events: {
    // The adapter only copies name and avatar on first sign-in; keep them in
    // step with the Google account on later sign-ins (a login-time write).
    async signIn({ user, profile, isNewUser }) {
      if (isNewUser || !profile || !user.id) return;
      const name = profile.name ?? null;
      const image = typeof profile.picture === "string" ? profile.picture : null;
      if (name === user.name && image === user.image) return;
      await prisma.user.update({ where: { id: user.id }, data: { name, image } });
    },
  },
});

/** One session lookup per request, shared by the layout and the page. */
export const getSession = cache(() => auth());

/** Guard for protected pages and server actions (defence in depth behind proxy.ts). */
export async function requireUser(callbackPath: string) {
  const session = await getSession();
  if (!session?.user?.id) redirect(loginPath(callbackPath));
  return session.user;
}
