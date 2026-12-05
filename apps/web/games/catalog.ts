// Plain per-game facts the server-rendered pages need (no React, no client code).
// The playable client views are in registry.ts.

/** Extra badge on the catalogue card, e.g. for test games. */
export const GAME_BADGES: Record<string, string> = {
  "click-race": "Test",
};

/** One-line rules shown in the lobby's Settings card for games with no settings. */
export const GAME_RULES: Record<string, string> = {
  "click-race": "No settings. A 30-second round: every tap is a point, up to 15 taps a second.",
};
