import { z } from "zod";

// @template-only Starter copied by `pnpm new-game` (see docs/ADDING_A_GAME.md); not registered anywhere.
// Template Game settings: what the host can choose for one room. Every field
// needs a default, because rooms are created with `settings: {}` and this
// schema fills in the rest.

export const TEMPLATE_GAME_SLUG = "template-game";

export const templateGameSettingsSchema = z.object({
  /** Length of one round. */
  roundSeconds: z.number().int().min(10).max(300).default(30),
});
export type TemplateGameSettings = z.infer<typeof templateGameSettingsSchema>;
