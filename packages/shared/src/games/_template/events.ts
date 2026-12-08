import { z } from "zod";

// Template Game socket events. Prefix every event with the game's slug so it can
// never clash with a platform event (room:*, game:*, chat:*) or another game.

export const TemplateGameEvents = {
  /** client → server: the player pressed the button. No payload. */
  Press: "template-game:press",
  /** server → client: the full state, on start, on join or sync, and after changes. */
  State: "template-game:state",
} as const;

/** Events a client may send. The platform routes only these to the game module. */
export const TEMPLATE_GAME_CLIENT_EVENTS = [TemplateGameEvents.Press] as const;

/** Presses counted per player per second; extra presses are ignored by the server. */
export const TEMPLATE_GAME_MAX_PRESSES_PER_SEC = 10;

/** A press carries nothing (undefined, null or an empty object). */
export const templateGamePressSchema = z.union([z.undefined(), z.null(), z.object({}).strict()]);

export const templateGameStateSchema = z.object({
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
export type TemplateGameState = z.infer<typeof templateGameStateSchema>;
