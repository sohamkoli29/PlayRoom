import type { AckResponse, RoomPlayerState } from "@playroom/shared";

/** What a game's client view gets to talk to the game server (lib/socket.ts). */
export type GameChannel = {
  /** Fire-and-forget game event, e.g. a click. */
  send: (event: string, payload?: unknown) => void;
  /** Listen for one of the game's server events; returns an unsubscribe function. */
  on: (event: string, handler: (payload: unknown) => void) => () => void;
  /** Ask the server to resend the game's full state (game:sync). */
  sync: () => Promise<AckResponse>;
};

/** Props every game view in games/registry.ts receives. */
export type GameViewProps = {
  youId: string;
  hostId: string;
  /** Live players from room:state, in join order. */
  players: RoomPlayerState[];
  settings: Record<string, unknown>;
  channel: GameChannel;
};
