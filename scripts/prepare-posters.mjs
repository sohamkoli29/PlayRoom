// pnpm posters:prepare
// Turns the source photos in apps/web/posters-src/ (git-ignored) into the
// committed default posters: each is centre-cropped to 4:3 (or 3:4 if portrait),
// resized to 1600 px on the long side, saved as a JPEG under 500 KB in
// apps/web/public/posters/, with a 400 px thumbnail in public/posters/thumbs/.
// Then it rewrites the poster manifest in packages/shared/src/poster-manifest.ts.
// The first poster (by file name) is the default.
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = fileURLToPath(new URL("..", import.meta.url));
const SOURCE = join(root, "apps/web/posters-src");
// Milestone 7 kept the full-size originals here; used if posters-src is missing or empty.
const FALLBACK = join(root, "apps/web/posters-originals");
const OUT = join(root, "apps/web/public/posters");
const THUMBS = join(OUT, "thumbs");
const MANIFEST = join(root, "packages/shared/src/poster-manifest.ts");

const LONG_SIDE = 1600;
const THUMB_LONG_SIDE = 400;
const MAX_BYTES = 500_000; // under 500 KB even counted in thousands
const THUMB_MAX_BYTES = 60_000;
const INPUT = new Set([".jpg", ".jpeg", ".png", ".webp", ".avif", ".tif", ".tiff"]);

function listPhotos(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => INPUT.has(extname(name).toLowerCase()) && statSync(join(dir, name)).isFile())
    .sort((a, b) => a.localeCompare(b));
}

/** "Golden Gate_bridge.JPG" → "golden-gate-bridge" */
function slugOf(name) {
  return basename(name, extname(name))
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

/** "golden-gate-bridge" → "Golden Gate Bridge" */
function titleOf(slug) {
  return slug
    .split("-")
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(" ");
}

/** The smallest-loss JPEG under `maxBytes`: lower the quality step by step. */
async function jpegUnder(pipeline, maxBytes, startQuality) {
  for (let quality = startQuality; quality >= 40; quality -= 4) {
    const buffer = await pipeline.clone().jpeg({ quality, mozjpeg: true, progressive: true }).toBuffer();
    if (buffer.length <= maxBytes) return { buffer, quality };
  }
  throw new Error(`can't get under ${Math.round(maxBytes / 1000)} KB even at quality 40`);
}

async function main() {
  let sourceDir = SOURCE;
  let photos = listPhotos(SOURCE);
  if (photos.length === 0) {
    photos = listPhotos(FALLBACK);
    sourceDir = FALLBACK;
    console.warn(
      `[posters] ${relative(root, SOURCE)} is missing or has no photos; using ${relative(root, FALLBACK)} instead.`,
    );
  }
  if (photos.length === 0) {
    console.error(`[posters] No photos found. Put .jpg/.png/.webp files in ${relative(root, SOURCE)}.`);
    process.exit(1);
  }

  mkdirSync(THUMBS, { recursive: true });
  const entries = [];
  const slugs = new Set();
  for (const name of photos) {
    const slug = slugOf(name);
    if (!slug) {
      console.warn(`[posters] skipping "${name}": no usable name for a slug`);
      continue;
    }
    if (slugs.has(slug)) {
      console.warn(`[posters] skipping "${name}": another file already makes the slug "${slug}"`);
      continue;
    }
    slugs.add(slug);

    // rotate() with no angle applies the EXIF orientation, so phone photos stand up.
    const oriented = sharp(join(sourceDir, name), { failOn: "none" }).rotate();
    const meta = await oriented.metadata();
    // EXIF orientations 5–8 are turned a quarter, so width and height swap.
    const turned = (meta.orientation ?? 1) >= 5;
    const info = { width: turned ? meta.height : meta.width, height: turned ? meta.width : meta.height };
    const portrait = info.height > info.width;
    const width = portrait ? (LONG_SIDE * 3) / 4 : LONG_SIDE;
    const height = portrait ? LONG_SIDE : (LONG_SIDE * 3) / 4;
    if (Math.max(info.width, info.height) < LONG_SIDE) {
      console.warn(`[posters] "${name}" is only ${info.width}×${info.height}; it will be enlarged and look soft.`);
    }

    const cropped = oriented.clone().resize(width, height, { fit: "cover", position: "centre" });
    const poster = await jpegUnder(cropped, MAX_BYTES, 84);
    const file = `${slug}.jpg`;
    writeFileSync(join(OUT, file), poster.buffer);

    const thumbW = portrait ? (THUMB_LONG_SIDE * 3) / 4 : THUMB_LONG_SIDE;
    const thumbH = portrait ? THUMB_LONG_SIDE : (THUMB_LONG_SIDE * 3) / 4;
    const thumb = await jpegUnder(sharp(poster.buffer).resize(thumbW, thumbH), THUMB_MAX_BYTES, 78);
    writeFileSync(join(THUMBS, file), thumb.buffer);

    entries.push({
      slug,
      title: titleOf(slug),
      file: `/posters/${file}`,
      thumb: `/posters/thumbs/${file}`,
      width,
      height,
    });
    console.log(
      `[posters] ${name} → ${file} ${width}×${height}, ${Math.round(poster.buffer.length / 1000)} KB (q${poster.quality}); ` +
        `thumb ${thumbW}×${thumbH}, ${Math.round(thumb.buffer.length / 1000)} KB`,
    );
  }

  const lines = entries.map(
    (e) =>
      `  { slug: ${JSON.stringify(e.slug)}, title: ${JSON.stringify(e.title)}, file: ${JSON.stringify(e.file)}, ` +
      `thumb: ${JSON.stringify(e.thumb)}, width: ${e.width}, height: ${e.height} },`,
  );
  writeFileSync(
    MANIFEST,
    [
      "// Generated by `pnpm posters:prepare` (scripts/prepare-posters.mjs). Don't edit by hand:",
      "// add or rename photos in apps/web/posters-src/ and run it again.",
      "// The files are served from apps/web/public/posters/; the first poster is the default.",
      "",
      "export type PosterEntry = {",
      "  slug: string;",
      "  title: string;",
      "  /** Full poster, 1600 px on the long side, 4:3 or 3:4. */",
      "  file: string;",
      "  /** 400 px thumbnail for the lobby picker. */",
      "  thumb: string;",
      "  width: number;",
      "  height: number;",
      "};",
      "",
      "export const POSTER_MANIFEST: readonly PosterEntry[] = [",
      ...lines,
      "];",
      "",
      `export const DEFAULT_POSTER_SLUG = ${JSON.stringify(entries[0].slug)};`,
      "",
    ].join("\n"),
  );
  console.log(`[posters] wrote ${entries.length} poster(s) and ${relative(root, MANIFEST)}`);

  // Old files are left alone (this script never deletes); list them so they can be removed by hand.
  const keep = new Set(entries.map((e) => `${e.slug}.jpg`));
  const stale = readdirSync(OUT).filter((n) => n.endsWith(".jpg") && !keep.has(n));
  if (stale.length > 0) {
    console.warn(`[posters] not in the manifest any more (delete if unused): ${stale.join(", ")}`);
  }
}

main().catch((error) => {
  console.error("[posters]", error instanceof Error ? error.message : error);
  process.exit(1);
});
