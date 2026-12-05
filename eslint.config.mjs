// Shared lint config for the game server and packages.
// apps/web has its own config (eslint-config-next).
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: ["**/node_modules/**", "**/dist/**", "**/generated/**", "apps/web/**"],
  },
  ...tseslint.configs.recommended,
);
