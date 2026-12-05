import { create } from "zustand";
import type { ChatMessage, Reaction, RoomState } from "@playroom/shared";

/**
 * connecting:   first connection attempt (under 3 s)
 * waking:       still not connected after 3 s, usually Render's cold start
 * connected:    joined the room
 * reconnecting: was connected, lost it, Socket.IO is retrying
 * error:        the server refused us (not a member, finished room, bad token)
 * left:         this user left the room (here or in another tab)
 */
export type ConnectionStatus =
  | "connecting"
  | "waking"
  | "connected"
  | "reconnecting"
  | "error"
  | "left";

/** A reaction floating up over the lobby; `x` is its horizontal position in %. */
export type FloatingReaction = Reaction & { x: number };

const MAX_MESSAGES = 200;

type RoomStore = {
  connection: ConnectionStatus;
  error: string | null;
  room: RoomState | null;
  messages: ChatMessage[];
  reactions: FloatingReaction[];
  setConnection: (connection: ConnectionStatus, error?: string | null) => void;
  setRoom: (room: RoomState) => void;
  addMessage: (message: ChatMessage) => void;
  addReaction: (reaction: Reaction) => void;
  removeReaction: (id: string) => void;
  reset: () => void;
};

const initial = {
  connection: "connecting" as ConnectionStatus,
  error: null,
  room: null,
  messages: [],
  reactions: [],
};

/** Live state of the room on screen, written by useRoomSocket (lib/socket.ts). */
export const useRoomStore = create<RoomStore>()((set) => ({
  ...initial,
  setConnection: (connection, error = null) => set({ connection, error }),
  setRoom: (room) => set({ room }),
  addMessage: (message) =>
    set((s) => ({ messages: [...s.messages, message].slice(-MAX_MESSAGES) })),
  addReaction: (reaction) =>
    set((s) => ({ reactions: [...s.reactions, { ...reaction, x: 10 + Math.random() * 80 }] })),
  removeReaction: (id) => set((s) => ({ reactions: s.reactions.filter((r) => r.id !== id) })),
  reset: () => set(initial),
}));
