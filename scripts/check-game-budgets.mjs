// pnpm check:budgets
//
// Enforces the performance budget for games (docs/ADDING_A_GAME.md#performance-budget-for-new-games):
//   1. Client JS: each registered game's view, bundled with only its own code and its
//      own npm packages (platform code and platform packages are already loaded),
//      must be under 300 KB gzipped.
//   2. Assets: everything a game ships under apps/web/public must total under 5 MB,
//      images under 500 KB each, sounds under 100 KB each, and no video files.
//   3. Platform bundle: platform files must not import a game's folder (games load
//      lazily through apps/web/games/registry.ts), apart from the known jigsaw
//      leaks listed below.
// No build, env vars or network needed. Exits 1 if any budget is exceeded.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, extname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));
const web = join(root, "apps/web");
const rel = (path) => relative(root, path).split(sep).join("/");

const KB = 1024;
const MB = 1024 * KB;
const BUDGET = {
  clientGzip: 300 * KB,
  assetsTotal: 5 * MB,
  image: 500 * KB,
  sound: 100 * KB,
};

const IMAGE_EXT = new Set([".jpg", ".jpeg", ".webp", ".avif", ".png", ".gif", ".svg"]);
const PREFERRED_IMAGE_EXT = new Set([".jpg", ".jpeg", ".webp", ".avif", ".svg"]);
const SOUND_EXT = new Set([".ogg", ".mp3", ".wav", ".m4a", ".aac", ".flac", ".opus"]);
const PREFERRED_SOUND_EXT = new Set([".ogg", ".mp3", ".opus"]);
const VIDEO_EXT = new Set([".mp4", ".webm", ".mov", ".avi", ".mkv", ".m4v", ".ogv"]);

/**
 * npm packages the platform already ships to every room page. A game importing them
 * adds nothing, so they're left out of its count. Anything else a game imports
 * (konva, a physics engine, a word list package...) counts against its budget.
 */
const PLATFORM_PACKAGES = new Set([
  "react",
  "react-dom",
  "next",
  "@playroom/shared",
  "zod",
  "lucide-react",
  "sonner",
  "zustand",
  "framer-motion",
  "@base-ui/react",
  "class-variance-authority",
  "cn",
  "clsx",
  "tailwind-merge",
  "socket.io-client",
  "livekit-client",
  "@livekit/components-react",
  "next-themes",
]);

/**
 * Games that predate the per-game folders keep some files elsewhere. New games
 * need no entry: their client code is apps/web/games/<slug>/ and their assets are
 * apps/web/public/games/<slug>/ plus the thumbnail apps/web/public/games/<slug>.*.
 */
const LEGACY = {
  jigsaw: {
    clientFiles: ["apps/web/store/jigsaw-store.ts"],
    assets: ["apps/web/public/posters"],
  },
};

/**
 * Platform files that import a game today (reusability audit items 1 and 2: the
 * lobby has no settings-panel slot yet). Remove entries as those are fixed. Don't add new ones.
 */
const KNOWN_PLATFORM_IMPORTS = new Set([
  "apps/web/components/room/lobby.tsx → jigsaw",
  "apps/web/components/room/settings-summary.tsx → jigsaw",
]);

// ---------- which games ----------

/** Registered games from the client registry, plus the starter template. */
function games() {
  const registry = readFileSync(join(web, "games/registry.ts"), "utf8");
  const found = [...registry.matchAll(/["']?([a-z0-9-]+)["']?\s*:\s*dynamic\(\s*\(\)\s*=>\s*import\(\s*["']\.\/([^"']+)["']/g)]
    .map(([, slug, path]) => ({ slug, dir: path.split("/")[0], entry: path }));
  if (existsSync(join(web, "games/_template"))) {
    found.push({ slug: "_template", dir: "_template", entry: "_template/template-game-view" });
  }
  return found;
}

function resolveEntry(path) {
  for (const ext of [".tsx", ".ts", "/index.tsx", "/index.ts"]) {
    const full = join(web, "games", path + ext);
    if (existsSync(full)) return full;
  }
  throw new Error(`can't find apps/web/games/${path}`);
}

// ---------- 1. client JS ----------

function packageName(spec) {
  const parts = spec.split("/");
  return spec.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
}

async function clientSize(game) {
  const owned = [join(web, "games", game.dir) + sep, ...(LEGACY[game.slug]?.clientFiles ?? []).map((f) => join(root, f))];
  const isOwned = (path) => owned.some((o) => path === o || path.startsWith(o));
  const SKIP = Symbol("skip");

  const ownership = {
    name: "game-ownership",
    setup(b) {
      b.onResolve({ filter: /\.css$/ }, (args) => ({ path: args.path, external: true }));
      b.onResolve({ filter: /.*/ }, async (args) => {
        if (args.kind === "entry-point" || args.pluginData === SKIP) return undefined;
        let spec = args.path;
        let dir = args.resolveDir;
        if (spec.startsWith("@/")) {
          spec = `./${spec.slice(2)}`;
          dir = web;
        }
        if (spec.startsWith(".")) {
          const result = await b.resolve(spec, { resolveDir: dir, kind: args.kind, pluginData: SKIP });
          if (result.errors.length > 0) return { errors: result.errors };
          // Platform code in apps/web is already loaded: don't count it.
          const inWeb = result.path.startsWith(web + sep) && !result.path.includes(`${sep}node_modules${sep}`);
          if (inWeb && !isOwned(result.path)) return { path: result.path, external: true };
          return { path: result.path };
        }
        if (PLATFORM_PACKAGES.has(packageName(spec))) return { path: spec, external: true };
        return undefined; // the game's own dependency: bundled and counted
      });
    },
  };

  const result = await build({
    entryPoints: [resolveEntry(game.entry)],
    bundle: true,
    write: false,
    minify: true,
    format: "esm",
    platform: "browser",
    target: "es2022",
    jsx: "automatic",
    logLevel: "silent",
    external: ["canvas"],
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [ownership],
  });
  const code = result.outputFiles.map((f) => f.contents);
  const raw = code.reduce((sum, c) => sum + c.length, 0);
  const gzip = code.reduce((sum, c) => sum + gzipSync(c, { level: 9 }).length, 0);
  return { raw, gzip };
}

// ---------- 2. assets ----------

function filesUnder(path) {
  if (!existsSync(path)) return [];
  if (!statSync(path).isDirectory()) return [path];
  return readdirSync(path).flatMap((entry) => filesUnder(join(path, entry)));
}

function assetsOf(game) {
  const publicGames = join(web, "public/games");
  const thumbs = existsSync(publicGames)
    ? readdirSync(publicGames)
        .filter((f) => f.startsWith(`${game.slug}.`))
        .map((f) => join(publicGames, f))
    : [];
  const paths = [join(publicGames, game.slug), ...thumbs, ...(LEGACY[game.slug]?.assets ?? []).map((p) => join(root, p))];
  return paths.flatMap(filesUnder);
}

function checkAssets(game, problems, warnings) {
  let total = 0;
  for (const file of assetsOf(game)) {
    const size = statSync(file).size;
    const ext = extname(file).toLowerCase();
    total += size;
    if (VIDEO_EXT.has(ext)) problems.push(`${rel(file)}: video files aren't allowed`);
    if (IMAGE_EXT.has(ext)) {
      if (size > BUDGET.image) problems.push(`${rel(file)}: image is ${kb(size)}, budget ${kb(BUDGET.image)}`);
      else if (!PREFERRED_IMAGE_EXT.has(ext)) warnings.push(`${rel(file)}: prefer compressed WebP or JPEG over ${ext}`);
    }
    if (SOUND_EXT.has(ext)) {
      if (size > BUDGET.sound) problems.push(`${rel(file)}: sound is ${kb(size)}, budget ${kb(BUDGET.sound)}`);
      else if (!PREFERRED_SOUND_EXT.has(ext)) warnings.push(`${rel(file)}: prefer OGG or MP3 over ${ext}`);
    }
  }
  if (total > BUDGET.assetsTotal) problems.push(`assets total ${mb(total)}, budget ${mb(BUDGET.assetsTotal)}`);
  return total;
}

// ---------- 3. platform imports ----------

function platformImports(gameDirs) {
  const leaks = [];
  const gameRoots = gameDirs.map((d) => join(web, "games", d) + sep);
  const skipDirs = new Set(["node_modules", ".next", ".turbo", "public"]);
  const walk = (dir) =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const full = join(dir, e.name);
      if (e.isDirectory()) return skipDirs.has(e.name) || gameRoots.includes(full + sep) ? [] : walk(full);
      return /\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [full] : [];
    });
  for (const file of walk(web)) {
    const path = rel(file);
    // The registry is the one place that may name game folders, and only lazily.
    if (path === "apps/web/games/registry.ts" || path.startsWith("apps/web/app/dev/")) continue;
    const text = readFileSync(file, "utf8");
    for (const [, spec] of text.matchAll(/(?:^|\n)\s*(?:import|export)[^"';]*?from\s+["']([^"']+)["']/g)) {
      let target = null;
      if (spec.startsWith("@/games/")) target = spec.slice("@/games/".length).split("/")[0];
      else if (spec.startsWith(".")) {
        const abs = join(dirname(file), spec);
        const hit = gameDirs.find((d) => abs.startsWith(join(web, "games", d)));
        target = hit ?? null;
      }
      if (!target || !gameDirs.includes(target)) continue;
      const key = `${path} → ${target}`;
      if (!KNOWN_PLATFORM_IMPORTS.has(key)) leaks.push(key);
    }
  }
  return leaks;
}

// ---------- report ----------

const kb = (n) => `${(n / KB).toFixed(1)} KB`;
const mb = (n) => `${(n / MB).toFixed(2)} MB`;

const list = games();
let failed = false;
console.log("\nGame performance budgets (docs/ADDING_A_GAME.md#performance-budget-for-new-games)\n");
console.log(`${"game".padEnd(14)}${"client JS (gzip)".padEnd(28)}${"assets".padEnd(22)}result`);

const details = [];
for (const game of list) {
  const problems = [];
  const warnings = [];
  let client = "error";
  try {
    const { gzip } = await clientSize(game);
    client = `${kb(gzip)} / ${kb(BUDGET.clientGzip)}`;
    if (gzip > BUDGET.clientGzip) problems.push(`client JS is ${kb(gzip)} gzipped, budget ${kb(BUDGET.clientGzip)}`);
  } catch (error) {
    problems.push(`couldn't bundle the client view: ${error.message.split("\n")[0]}`);
  }
  const assets = checkAssets(game, problems, warnings);
  if (problems.length > 0) failed = true;
  console.log(
    `${game.slug.padEnd(14)}${client.padEnd(28)}${`${mb(assets)} / ${mb(BUDGET.assetsTotal)}`.padEnd(22)}${problems.length ? "FAIL" : "ok"}`,
  );
  details.push(...problems.map((p) => `  ✗ ${game.slug}: ${p}`), ...warnings.map((w) => `  ! ${game.slug}: ${w}`));
}

const leaks = platformImports(list.map((g) => g.dir));
if (leaks.length > 0) failed = true;
details.push(...leaks.map((l) => `  ✗ platform imports a game directly (${l}); load games only through apps/web/games/registry.ts`));

if (details.length > 0) console.log(`\n${details.join("\n")}`);
console.log(failed ? "\nBudget check failed.\n" : "\nAll games are within budget.\n");
process.exit(failed ? 1 : 0);
