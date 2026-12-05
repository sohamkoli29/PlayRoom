import type { RoomState } from "./schemas/socket.ts";

/**
 * Why the host can't start yet, or null if they can. The game server enforces
 * this; the lobby uses the same rule to explain a disabled Start button.
 * Solo starts are fine: with nobody else online there is nobody to wait for.
 */
export function startBlockReason(state: RoomState, minPlayers: number): string | null {
  if (state.status !== "LOBBY") return "The game has already started";
  const online = state.players.filter((player) => player.online);
  if (online.length < minPlayers) {
    return `This game needs at least ${minPlayers} players online`;
  }
  const waitingFor = online.filter((player) => player.id !== state.hostId && !player.ready);
  if (waitingFor.length > 0) {
    const names = waitingFor.map((player) => player.name).join(", ");
    return `Waiting for ${names} to get ready`;
  }
  return null;
}
