import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/auth.config";
import { loginPath } from "@/lib/redirects";

// Next.js 16 renamed middleware.ts to proxy.ts (it now runs on Node.js).
// It verifies the session JWT with the DB-free config, so no Neon query here.
const { auth } = NextAuth(authConfig);

const PUBLIC_PATHS = new Set(["/", "/login"]);

export default auth((request) => {
  const { pathname, search } = request.nextUrl;

  if (PUBLIC_PATHS.has(pathname) || pathname.startsWith("/api/auth/")) {
    return NextResponse.next();
  }
  if (request.auth?.user) return NextResponse.next();

  // APIs answer 401 instead of redirecting to an HTML page.
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.redirect(new URL(loginPath(pathname + search), request.url));
});

export const config = {
  // Skip Next internals, default posters and static files from public/.
  matcher: [
    "/((?!_next/static|_next/image|posters/|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt)$).*)",
  ],
};
