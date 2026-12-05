// The contract every game implements on the server (doc: "Project folder structure").
// Platform code (RoomManager) owns rooms, presence and chat; a GameModule owns one
// running game's state and rules. Defined in Milestone 4, first used in Milestone 6.

export type GamePlayer = { id: string; name: string; image: string | null; online: boolean };

export type FinalScore = { userId: string; score: number; placed: number };

/** What the platform gives a running game. */
export interface GameContext<Settings> {
  readonly roomCode: string;
  readonly settings: Settings;
  /** Players currently seated, in join order. */
  players(): GamePlayer[];
  /** Send an event to everyone in the room. */
  broadcast(event: string, payload: unknown): void;
  /** Send an event to one player's open tabs. */
  sendTo(userId: string, event: string, payload: unknown): void;
  /** End the game: the platform writes results to Neon and emits game:over. */
  endGame(scores: FinalScore[]): void;
}

export interface GameModule<Settings = unknown, State = unknown> {
  /** Matches Game.slug, e.g. "jigsaw". */
  readonly slug: string;
  /** Event names this game listens for (e.g. "piece:grab"); the platform routes them here. */
  readonly events: readonly string[];

  /** The host pressed Start: build the initial state. */
  onInit(ctx: GameContext<Settings>): void;
  /** A player joined or rejoined mid-game: send them the full state. */
  onJoin(ctx: GameContext<Settings>, userId: string): void;
  /**
   * A game event from a player. `payload` is untrusted: validate it with the
   * game's Zod schema. The server, never the client, decides outcomes and points.
   */
  onEvent(ctx: GameContext<Settings>, userId: string, event: string, payload: unknown): void;
  /** A player left or timed out. */
  onLeave(ctx: GameContext<Settings>, userId: string): void;
  /** Snapshot of the game's state (for late joiners and debugging). */
  getState(): State;
}
