// pnpm new-game <slug> "<Name>" [--dry-run]
//
// Scaffolds a new game from the starter templates (docs/ADDING_A_GAME.md):
//   packages/shared/src/games/_template/        → packages/shared/src/games/<slug>/
//   apps/game-server/src/games/_template/       → apps/game-server/src/games/<slug>/
//   apps/game-server/test/template-game.test.ts → apps/game-server/test/<slug>.test.ts
//   apps/web/games/_template/                   → apps/web/games/<slug>/
//   apps/web/public/games/_template.svg         → apps/web/public/games/<slug>.svg
// and adds one entry to each registry at its "pnpm new-game:" marker comment:
// shared exports, the settings-schema map, the server registry, the client
// registry, the lobby rules line and a seed row with enabled: false.
//
// It never touches git, the database or any account. Nothing is written if a
// check fails. --dry-run prints the plan and writes nothing.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const rel = (path) => relative(root, path).replaceAll("\\", "/");

// ---------- arguments ----------

const args = process.argv.slice(2).filter((a) => a !== "--");
const dryRun = args.includes("--dry-run");
const [slug, name] = args.filter((a) => !a.startsWith("--"));

const SLUG_RE = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const NAME_RE = /^[\p{L}\p{N} &'!?.,:-]+$/u;
const RESERVED = new Set(["_template", "template-game", "template", "new", "dev", "api"]);

function fail(message) {
  console.error(`\nnew-game: ${message}\n`);
  console.error('Usage: pnpm new-game <slug> "<Name>" [--dry-run]');
  console.error('   e.g. pnpm new-game word-chain "Word Chain"\n');
  process.exit(1);
}

if (!slug || !name) fail("give a slug and a display name.");
if (!SLUG_RE.test(slug) || slug.length > 40) {
  fail(`"${slug}" isn't a valid slug: lowercase letters, digits and single hyphens, starting with a letter, at most 40 characters.`);
}
if (RESERVED.has(slug)) fail(`"${slug}" is reserved.`);
const trimmedName = name.trim();
if (trimmedName.length === 0 || trimmedName.length > 40 || !NAME_RE.test(trimmedName)) {
  fail(`"${name}" isn't a valid name: 1-40 letters, digits, spaces and & ' ! ? . , : -`);
}

// ---------- names ----------

const words = slug.split("-");
const pascal = words.map((w) => w[0].toUpperCase() + w.slice(1)).join("");
const camel = pascal[0].toLowerCase() + pascal.slice(1);
const constant = words.join("_").toUpperCase();
if (/^\d/.test(pascal)) fail("the slug must start with a letter.");

/** Replaces the template's tokens. Order matters: longer and more specific first. */
function rename(text, { xml = false } = {}) {
  const displayName = xml
    ? trimmedName.replaceAll("&", "&amp;").replaceAll("'", "&apos;")
    : trimmedName;
  return text
    .replaceAll("Template Game", displayName)
    .replaceAll("TemplateGame", pascal)
    .replaceAll("templateGame", camel)
    .replaceAll("TEMPLATE_GAME", constant)
    .replaceAll("template-game", slug)
    .replaceAll("_template", slug);
}

/** Drops the lines that only make sense in the template itself. */
function stripTemplateOnly(text) {
  return text
    .split(/\r?\n/)
    .filter((line) => !line.includes("@template-only"))
    .join(text.includes("\r\n") ? "\r\n" : "\n");
}

// ---------- plan: files to copy ----------

const copies = [
  { from: "packages/shared/src/games/_template", to: `packages/shared/src/games/${slug}` },
  { from: "apps/game-server/src/games/_template", to: `apps/game-server/src/games/${slug}` },
  { from: "apps/game-server/test/template-game.test.ts", to: `apps/game-server/test/${slug}.test.ts` },
  { from: "apps/web/games/_template", to: `apps/web/games/${slug}` },
  { from: "apps/web/public/games/_template.svg", to: `apps/web/public/games/${slug}.svg` },
];

/** Every file to write: [source, destination]. File names are renamed too. */
function filesOf(from, to) {
  const source = join(root, from);
  if (!existsSync(source)) fail(`template missing: ${from}`);
  if (!statSync(source).isDirectory()) return [[source, join(root, to)]];
  return readdirSync(source).flatMap((entry) => filesOf(join(from, entry), join(to, rename(entry))));
}

const writes = []; // { path, content }
for (const { from, to } of copies) {
  if (existsSync(join(root, to))) fail(`${to} already exists. Is "${slug}" already a game?`);
  for (const [source, destination] of filesOf(from, to)) {
    const raw = readFileSync(source, "utf8");
    const content = rename(stripTemplateOnly(raw), { xml: source.endsWith(".svg") });
    writes.push({ path: destination, content });
  }
}

// ---------- plan: registry entries ----------

const q = JSON.stringify; // quoted, escaped string literal
const registryEdits = [
  {
    file: "packages/shared/src/index.ts",
    marker: "// pnpm new-game: exports go above this line",
    lines: [`export * from "./games/${slug}/index.ts";`],
  },
  {
    file: "packages/shared/src/schemas/room.ts",
    marker: "// pnpm new-game: imports go above this line",
    lines: [`import { ${camel}SettingsSchema } from "../games/${slug}/index.ts";`],
  },
  {
    file: "packages/shared/src/schemas/room.ts",
    marker: "// pnpm new-game: entries go above this line",
    lines: [`  ${q(slug)}: ${camel}SettingsSchema,`],
  },
  {
    file: "apps/game-server/src/games/registry.ts",
    marker: "// pnpm new-game: imports go above this line",
    lines: [`import { create${pascal} } from "./${slug}/${pascal}Module.ts";`],
  },
  {
    file: "apps/game-server/src/games/registry.ts",
    marker: "// pnpm new-game: entries go above this line",
    lines: [`  ${q(slug)}: create${pascal},`],
  },
  {
    file: "apps/web/games/registry.ts",
    marker: "// pnpm new-game: entries go above this line",
    lines: [
      `  ${q(slug)}: dynamic(() => import("./${slug}/${slug}-view"), {`,
      "    ssr: false,",
      "    loading: GameLoading,",
      "  }),",
    ],
  },
  {
    file: "apps/web/games/catalog.ts",
    marker: "// pnpm new-game: rules go above this line",
    lines: [`  ${q(slug)}: "Press the button as often as you can before the round ends. (Replace with your rules.)",`],
  },
  {
    file: "packages/db/prisma/seed.ts",
    marker: "// pnpm new-game: games go above this line",
    lines: [
      "  {",
      `    // Added by pnpm new-game. Set enabled: true only on your own dev database.`,
      `    slug: ${q(slug)},`,
      `    name: ${q(trimmedName)},`,
      `    description: "One or two sentences about ${trimmedName.replaceAll('"', "")}.",`,
      `    thumbnail: "/games/${slug}.svg",`,
      "    minPlayers: 1,",
      "    maxPlayers: 8,",
      "    enabled: false,",
      "  },",
    ],
  },
];

const edited = new Map(); // path → content
for (const { file, marker, lines } of registryEdits) {
  const path = join(root, file);
  const original = readFileSync(path, "utf8");
  const keyRe = new RegExp(`^\\s*["']?${slug}["']?\\s*:`, "m");
  if (original.includes(`"${slug}"`) || original.includes(`/${slug}/`) || keyRe.test(original)) {
    fail(`${file} already mentions "${slug}".`);
  }
  const text = edited.get(path) ?? original;
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const all = text.split(/\r?\n/);
  const at = all.findIndex((line) => line.trim() === marker);
  if (at === -1) fail(`marker not found in ${file}: "${marker}". Add it back, then re-run.`);
  all.splice(at, 0, ...lines);
  edited.set(path, all.join(eol));
}

// ---------- write ----------

console.log(`\n${dryRun ? "[dry run] would create" : "Creating"} "${trimmedName}" (${slug})\n`);
for (const { path, content } of writes) {
  console.log(`  + ${rel(path)}`);
  if (!dryRun) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
}
for (const [path, content] of edited) {
  console.log(`  ~ ${rel(path)}`);
  if (!dryRun) writeFileSync(path, content);
}

if (dryRun) {
  console.log("\nNothing was written.\n");
  process.exit(0);
}

console.log(`
Done. Next steps (docs/ADDING_A_GAME.md):
  1. pnpm typecheck; pnpm lint; pnpm test
  2. Build your rules in apps/game-server/src/games/${slug}/${pascal}Module.ts
     and the board in apps/web/games/${slug}/${slug}-view.tsx
  3. Replace the thumbnail apps/web/public/games/${slug}.svg and the rules line in apps/web/games/catalog.ts
  4. To play it locally: set enabled: true for "${slug}" in packages/db/prisma/seed.ts
     (your own dev database only), run pnpm db:seed, then open http://localhost:3000/games/${slug}
`);
