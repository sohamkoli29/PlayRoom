import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Workspace packages ship TypeScript source; Next compiles them.
  transpilePackages: ["@playroom/db", "@playroom/shared", "@playroom/jigsaw-core"],
  // Prisma's driver adapter uses `pg`, which must stay a Node require, not bundled.
  serverExternalPackages: ["pg"],
};

export default nextConfig;
