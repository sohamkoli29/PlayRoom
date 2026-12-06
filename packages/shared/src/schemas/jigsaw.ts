import { z } from "zod";
import { DEFAULT_POSTER_SLUG } from "../poster-manifest.ts";

// Host settings from the doc's "Host settings before start" table.
export const PIECE_COUNTS = [12, 24, 48, 100, 200, 300] as const;
/** Phones and tablets cap puzzles here so the board stays smooth (doc: "Risks and gotchas"). */
export const TOUCH_MAX_PIECES = 100;
export const KNOB_STYLES = ["classic", "peanut", "round", "square", "weave", "mixed"] as const;
export const CUT_STYLES = ["grid", "wavy", "random"] as const;
export const TIME_LIMITS_MIN = [10, 20, 30] as const; // null = no limit

// Slug of the default poster: the first one in the generated manifest
// (posters.ts has the list; the files are in apps/web/public/posters/).
export { DEFAULT_POSTER_SLUG };

const posterImageSchema = z.object({
  source: z.literal("poster"),
  slug: z.string().regex(/^[a-z0-9-]{1,40}$/, "Invalid poster"),
});

/**
 * Temporary Cloudinary upload (Milestone 10). The host sends url, publicId and
 * the photo's size; the game server checks the publicId with Cloudinary, then
 * replaces url, width and height with Cloudinary's own values. url and publicId
 * become null once the file is deleted (game over, image swapped, room closed).
 */
const uploadImageSchema = z.object({
  source: z.literal("upload"),
  url: z.url().max(500).nullable(),
  publicId: z
    .string()
    .max(200)
    .regex(/^[A-Za-z0-9_\-/]+$/, "Invalid upload id")
    .nullable(),
  width: z.number().int().positive().max(20_000).nullable().default(null),
  height: z.number().int().positive().max(20_000).nullable().default(null),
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

/** Shown to the host when the room's photo is gone (deleted after the last game). */
export const PICK_NEW_IMAGE = "Pick a new photo or poster";

/**
 * Why these settings can't be played, or null. Every shape, cut and rotation
 * setting is playable since Milestone 10; only a deleted upload can't be.
 * The game server refuses to start otherwise, and the lobby explains it.
 */
export function jigsawUnplayableReason(settings: JigsawSettings): string | null {
  if (settings.image.source === "upload" && (!settings.image.url || !settings.image.publicId)) {
    return PICK_NEW_IMAGE;
  }
  return null;
}
