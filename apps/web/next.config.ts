import type { NextConfig } from "next";

// NEXT_PUBLIC_* values are baked into the browser bundle at build time. Without them
// a Vercel build would quietly point players at localhost, so fail the build instead.
if (process.env.VERCEL) {
  const missing = ["NEXT_PUBLIC_GAME_SERVER_URL", "NEXT_PUBLIC_LIVEKIT_URL"].filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(`Set ${missing.join(" and ")} in Vercel → Settings → Environment Variables, then redeploy.`);
  }
}

const nextConfig: NextConfig = {
  // Workspace packages ship TypeScript source; Next compiles them.
  transpilePackages: ["@playroom/db", "@playroom/shared", "@playroom/jigsaw-core"],
  // Prisma's driver adapter uses `pg`, and the Cloudinary SDK loads files at runtime:
  // both stay Node requires, not bundled.
  serverExternalPackages: ["pg", "cloudinary"],
};

export default nextConfig;
