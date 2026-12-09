import { z } from "zod";

export const MissingWordEvents = {
  Select: "missing-word:select",
  Drag: "missing-word:drag",
  Wrong: "missing-word:wrong",
  State: "missing-word:state",
} as const;

export const MISSING_WORD_CLIENT_EVENTS = [MissingWordEvents.Select, MissingWordEvents.Drag] as const;

const cell = z.number().int().min(0).max(143);
export const missingWordSelectSchema = z.object({ from: cell, to: cell }).strict();

export const missingWordDragSchema = z.object({
  userId: z.string(),
  line: z.object({ from: cell, to: cell }).nullable(),
});

export const missingWordStateSchema = z.object({
  size: z.number().int(),
  grid: z.string(),
  category: z.string(),
  remainingMs: z.number().int().nonnegative().nullable(),
  words: z.array(
    z.object({ hint: z.string(), foundBy: z.string().nullable(), cells: z.array(z.number().int()) }),
  ),
  scores: z.array(
    z.object({
      userId: z.string(),
      name: z.string(),
      score: z.number().int(),
      streak: z.number().int(),
      streakMs: z.number().int(),
    }),
  ),
});
export type MissingWordState = z.infer<typeof missingWordStateSchema>;