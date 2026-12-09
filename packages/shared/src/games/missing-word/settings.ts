import { z } from "zod";

export const MISSING_WORD_SLUG = "missing-word";

export const MISSING_WORD_LEVELS = {
  easy: { size: 8, words: 6, blanks: 1, points: 10 },
  medium: { size: 10, words: 8, blanks: 2, points: 15 },
  hard: { size: 12, words: 10, blanks: 3, points: 20 },
} as const;

export const MISSING_WORD_TIME_LIMITS = [3, 5, 10, 15, 20, 25, 30] as const;

export const MISSING_WORD_STREAK = { windowMs: 30_000, from: 3, multiplier: 1.5 } as const;

export const missingWordSettingsSchema = z.object({
  difficulty: z.enum(["easy", "medium", "hard"]).default("easy"),
  /** Minutes; null means no limit. */
  timeLimit: z
    .number()
    .refine((n) => (MISSING_WORD_TIME_LIMITS as readonly number[]).includes(n), "Unsupported time limit")
    .nullable()
    .default(5),
});
export type MissingWordSettings = z.infer<typeof missingWordSettingsSchema>;