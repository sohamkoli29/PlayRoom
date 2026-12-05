import { z } from "zod";

// Click Race: the Milestone 6 test game that proves the GameModule plug-in path.

export const CLICK_RACE_ROUND_SEC = 30;
/** Clicks counted per player per second; extra clicks are ignored by the server. */
export const CLICK_RACE_MAX_CLICKS_PER_SEC = 15;
/** Score broadcasts per second, at most. */
export const CLICK_RACE_BROADCASTS_PER_SEC = 10;

export const ClickRaceEvents = {
  /** client → server: one tap. No payload. */
  Click: "click-race:click",
  /** server → client: full state (on start, on join or sync, then at most 10/s). */
  State: "click-race:state",
} as const;

/** Click Race has no host settings. */
export const clickRaceSettingsSchema = z.object({});
export type ClickRaceSettings = z.infer<typeof clickRaceSettingsSchema>;

/** A click carries nothing (an empty object or null is tolerated). */
export const clickRaceClickSchema = z.union([z.undefined(), z.null(), z.object({}).strict()]);

export const clickRaceStateSchema = z.object({
  /** Time left when the server sent this; the client counts down from it. */
  remainingMs: z.number().int().nonnegative(),
  durationSec: z.number().int().positive(),
  scores: z.array(
    z.object({
      userId: z.string(),
      name: z.string(),
      image: z.string().nullable(),
      score: z.number().int().nonnegative(),
    }),
  ),
});
export type ClickRaceState = z.infer<typeof clickRaceStateSchema>;
