import { z } from "zod";

// Host settings from the doc's "Host settings before start" table.
export const PIECE_COUNTS = [12, 24, 48, 100, 200, 300] as const;
export const KNOB_STYLES = ["classic", "peanut", "round", "square", "mixed"] as const;
export const CUT_STYLES = ["grid", "wavy", "random"] as const;
export const TIME_LIMITS_MIN = [10, 20, 30] as const; // null = no limit

/**
 * Slug of the default poster. The poster list itself lives in
 * apps/web/lib/posters.ts; the files are in apps/web/public/posters/.
 */
export const DEFAULT_POSTER_SLUG = "city-lagoon";

const posterImageSchema = z.object({
  source: z.literal("poster"),
  slug: z.string().regex(/^[a-z0-9-]{1,40}$/, "Invalid poster"),
});

// Temporary Cloudinary upload (Milestone 10). url/publicId become null once deleted.
const uploadImageSchema = z.object({
  source: z.literal("upload"),
  url: z.url().nullable(),
  publicId: z.string().max(200).nullable(),
});

export const puzzleImageSchema = z.discriminatedUnion("source", [
  posterImageSchema,
  uploadImageSchema,
]);
export type PuzzleImage = z.infer<typeof puzzleImageSchema>;

export const jigsawSettingsSchema = z.object({
  pieceCount: z
    .number()
    .int()
    .refine((n) => (PIECE_COUNTS as readonly number[]).includes(n), "Unsupported piece count")
    .default(48),
  knobStyle: z.enum(KNOB_STYLES).default("classic"),
  knobsPerEdge: z.union([z.literal(1), z.literal(2)]).default(1),
  cutStyle: z.enum(CUT_STYLES).default("grid"),
  rotation: z.boolean().default(false),
  ghostImage: z.boolean().default(true),
  timeLimit: z
    .number()
    .int()
    .refine((n) => (TIME_LIMITS_MIN as readonly number[]).includes(n), "Unsupported time limit")
    .nullable()
    .default(null),
  image: puzzleImageSchema.default({ source: "poster", slug: DEFAULT_POSTER_SLUG }),
});

export type JigsawSettings = z.infer<typeof jigsawSettingsSchema>;

/**
 * Why these settings can't be played yet, or null. Milestone 8 plays classic knobs
 * on a straight grid with a default poster; the rest arrives in Milestone 10. The
 * game server refuses to start otherwise, and the lobby greys those options out.
 */
export function jigsawUnsupportedReason(settings: JigsawSettings): string | null {
  if (settings.knobStyle !== "classic") return "Knob shapes other than Classic are coming in Milestone 10";
  if (settings.knobsPerEdge !== 1) return "Two knobs per edge are coming in Milestone 10";
  if (settings.cutStyle !== "grid") return "Wavy and random cuts are coming in Milestone 10";
  if (settings.rotation) return "Piece rotation is coming in Milestone 10";
  if (settings.image.source !== "poster") return "Photo uploads are coming in Milestone 10";
  return null;
}
