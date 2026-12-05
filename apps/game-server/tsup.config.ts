import { defineConfig } from "tsup";

// Production build for Render: one ESM file in dist/, run with `node dist/index.js`.
// Workspace packages (@playroom/*) ship TypeScript source, so they're bundled in;
// npm dependencies stay external and load from node_modules at runtime (that's why
// @prisma/client, @prisma/adapter-pg and pg are also dependencies of this app).
export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  platform: "node",
  target: "node22",
  outDir: "dist",
  clean: true,
  sourcemap: true,
  noExternal: [/^@playroom\//],
});
