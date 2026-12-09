import dynamic from "next/dynamic";
import { createElement, type ComponentType } from "react";
import { GameLoading } from "@/components/room/game-loading";
import type { GameViewProps } from "./types";

/**
 * Game.slug → client game view, each loaded on demand in its own chunk.
 * Adding a game means a new folder in games/ and one line here.
 */
const registry: Record<string, ComponentType<GameViewProps>> = {
  "click-race": dynamic(() => import("./click-race/click-race-game"), {
    ssr: false,
    loading: GameLoading,
  }),
  // Milestone 7: single-player board only; Milestone 8 wires it to the game server.
  jigsaw: dynamic(() => import("./jigsaw/jigsaw-game"), {
    ssr: false,
    loading: GameLoading,
  }),
  "missing-word": dynamic(() => import("./missing-word/missing-word-view"), {
    ssr: false,
    loading: GameLoading,
  }),
  // pnpm new-game: entries go above this line
};

export function hasGameView(slug: string): boolean {
  return Object.hasOwn(registry, slug);
}

/** Renders the game's view for `slug` (check hasGameView first). */
export function GameView({ slug, ...props }: GameViewProps & { slug: string }) {
  const view = Object.hasOwn(registry, slug) ? registry[slug] : undefined;
  return view ? createElement(view, props) : null;
}
