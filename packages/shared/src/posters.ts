import { DEFAULT_POSTER_SLUG } from "./schemas/jigsaw.ts";

// Default puzzle posters. The files are served by Vercel from apps/web/public/posters/
// (no database); this manifest lives in the shared package so the game server also
// knows each image's size and can cut the same puzzle the browsers will.
// Each file is cropped to 16:9 or 3:4 and kept under 500 KB. Adding a poster means
// dropping the file in apps/web/public/posters/ and adding one entry here.
export type Poster = { slug: string; title: string; file: string; width: number; height: number };

export const POSTERS: readonly Poster[] = [
  { slug: DEFAULT_POSTER_SLUG, title: "City Lagoon", file: "/posters/city.jpg", width: 2048, height: 1152 },
  { slug: "forest-trail", title: "Forest Trail", file: "/posters/forest.jpg", width: 1200, height: 1600 },
  { slug: "sunset-sky", title: "Sunset Sky", file: "/posters/sunset.jpg", width: 1536, height: 2048 },
];

export function getPoster(slug: string): Poster | undefined {
  return POSTERS.find((poster) => poster.slug === slug);
}

/** The poster for `slug`, or the default one for an unknown or retired slug. */
export function posterOrDefault(slug: string | undefined): Poster {
  return (slug ? getPoster(slug) : undefined) ?? getPoster(DEFAULT_POSTER_SLUG) ?? POSTERS[0]!;
}
