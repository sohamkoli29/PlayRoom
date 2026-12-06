import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Workspace packages ship TypeScript source; Next compiles them.
  transpilePackages: ["@playroom/db", "@playroom/shared", "@playroom/jigsaw-core"],
  // Prisma's driver adapter uses `pg`, and the Cloudinary SDK loads files at runtime:
  // both stay Node requires, not bundled.
  serverExternalPackages: ["pg", "cloudinary"],
};

export default nextConfig;
