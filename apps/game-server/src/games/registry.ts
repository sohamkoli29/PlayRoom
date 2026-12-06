import type { GameModuleFactory } from "./GameModule.ts";
import { createClickRace } from "./click-race/ClickRaceGame.ts";
import { createJigsaw } from "./jigsaw/JigsawGame.ts";

/**
 * Game.slug → GameModule factory. Adding a game means a new folder in games/
 * and one line here; RoomManager never imports a game directly.
 */
const registry: Record<string, GameModuleFactory> = {
  "click-race": createClickRace,
  jigsaw: createJigsaw,
};

export function getGameModuleFactory(slug: string): GameModuleFactory | null {
  return Object.hasOwn(registry, slug) ? (registry[slug] ?? null) : null;
}
