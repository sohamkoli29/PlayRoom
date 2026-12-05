import type { GameModuleFactory } from "./GameModule.ts";
import { createClickRace } from "./click-race/ClickRaceGame.ts";

/**
 * Game.slug → GameModule factory. Adding a game means a new folder in games/
 * and one line here; RoomManager never imports a game directly.
 */
const registry: Record<string, GameModuleFactory> = {
  "click-race": createClickRace,
};

export function getGameModuleFactory(slug: string): GameModuleFactory | null {
  return Object.hasOwn(registry, slug) ? (registry[slug] ?? null) : null;
}
