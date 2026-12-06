import type { BadgeId, GameOverPayload } from "@playroom/shared";

// The contract every game implements on the server (doc: "Project folder structure").
// Platform code (RoomManager) owns rooms, presence and chat; a GameModule owns one
// running game's state and rules. Defined in Milestone 4, first used in Milestone 6.
// The platform creates one GameModule instance per game played (see registry.ts).

export type GamePlayer = { id: string; name: string; image: string | null; online: boolean };

export type FinalScore = {
  userId: string;
  score: number;
  placed: number;
  /** Milestone 9: games with streaks and badges fill these in. */
  bestStreak?: number;
  badges?: BadgeId[];
};

/** Optional game-specific fields added to game:over (Milestone 8, jigsaw summary in 9). */
export type GameOverExtra = Pick<GameOverPayload, "placedBy" | "reason" | "jigsaw">;

/** What the platform gives a running game. */
export interface GameContext<Settings> {
  readonly roomCode: string;
  readonly settings: Settings;
  /** Players currently seated, in join order. */
  players(): GamePlayer[];
  /**
   * Send an event to everyone in the room. `except` leaves out one player's tabs;
   * `volatile` lets Socket.IO drop it for a client that isn't ready (live drags).
   */
  broadcast(event: string, payload: unknown, options?: { except?: string; volatile?: boolean }): void;
  /** Send an event to one player's open tabs. */
  sendTo(userId: string, event: string, payload: unknown): void;
  /**
   * End the game: the platform emits game:over, writes results to Neon in one
   * transaction and disposes the module. Calls after the first are ignored.
   */
  endGame(scores: FinalScore[], extra?: GameOverExtra): void;
}

export interface GameModule<Settings = unknown, State = unknown> {
  /** Matches Game.slug, e.g. "jigsaw". */
  readonly slug: string;
  /** Event names this game listens for (e.g. "piece:grab"); the platform routes them here. */
  readonly events: readonly string[];

  /** The host pressed Start: build the initial state. */
  onInit(ctx: GameContext<Settings>): void;
  /**
   * A player joined or rejoined mid-game, or their game view asked for a resync
   * (game:sync): send them the full state. May be called more than once per player.
   */
  onJoin(ctx: GameContext<Settings>, userId: string): void;
  /**
   * A game event from a player. `payload` is untrusted: validate it with the
   * game's Zod schema. The server, never the client, decides outcomes and points.
   */
  onEvent(ctx: GameContext<Settings>, userId: string, event: string, payload: unknown): void;
  /** A player left or timed out. */
  onLeave(ctx: GameContext<Settings>, userId: string): void;
  /**
   * Optional (Milestone 8): a player's last tab disconnected. Their seat is kept
   * for the reconnect window, but anything they were holding should be let go.
   */
  onDisconnect?(ctx: GameContext<Settings>, userId: string): void;
  /**
   * Optional (Milestone 8): checked before the game starts. Returns why these
   * settings can't be played yet, or null.
   */
  validateSettings?(settings: unknown): string | null;
  /** Snapshot of the game's state (for late joiners and debugging). */
  getState(): State;
  /** Stop every timer. Called once the game is over or the room closes. */
  dispose(): void;
}

/** Makes a fresh GameModule for one game. */
export type GameModuleFactory = () => GameModule;
