import { POSTER_MANIFEST, type PosterEntry } from "./poster-manifest.ts";
import { DEFAULT_POSTER_SLUG } from "./schemas/jigsaw.ts";

// Default puzzle posters. The files are served by Vercel from apps/web/public/posters/
// (no database); this list lives in the shared package so the game server also
// knows each image's size and can cut the same puzzle the browsers will.
// `pnpm posters:prepare` crops each source photo to 4:3 or 3:4, keeps it under
// 500 KB, makes a thumbnail and regenerates poster-manifest.ts.
export type Poster = PosterEntry;

export const POSTERS: readonly Poster[] = POSTER_MANIFEST;

export function getPoster(slug: string): Poster | undefined {
  return POSTERS.find((poster) => poster.slug === slug);
}

/** The poster for `slug`, or the default one for an unknown or retired slug. */
export function posterOrDefault(slug: string | undefined): Poster {
  return (slug ? getPoster(slug) : undefined) ?? getPoster(DEFAULT_POSTER_SLUG) ?? POSTERS[0]!;
}

/** The first poster: where a room's image goes back to after a custom (uploaded) puzzle. */
export function firstPoster(): Poster {
  return POSTERS[0]!;
}
