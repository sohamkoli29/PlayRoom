import { DEFAULT_POSTER_SLUG } from "@playroom/shared";

// Default puzzle posters, served by Vercel from public/posters/ (no database).
// The image files and the rest of the list are added in Milestone 10.
export type Poster = { slug: string; title: string; file: string; width: number; height: number };

export const POSTERS: readonly Poster[] = [
  {
    slug: DEFAULT_POSTER_SLUG,
    title: "Mountain Lake",
    file: "/posters/mountain-lake.jpg",
    width: 1600,
    height: 1200,
  },
];

export function getPoster(slug: string): Poster | undefined {
  return POSTERS.find((poster) => poster.slug === slug);
}
