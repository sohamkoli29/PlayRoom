import type { z } from "zod";
import {
  PlatformEvents as E,
  chatSendSchema,
  playerReadySchema,
  reactionSendSchema,
  roomJoinSchema,
  roomSettingsSchema,
  type Ack,
  type AckResponse,
  type ClientToServerEvents,
} from "@playroom/shared";
import type { RoomManager } from "../rooms/RoomManager.ts";
import type { AppSocket } from "../types.ts";

type Result = AckResponse | Promise<AckResponse>;

const PLATFORM_EVENTS: ReadonlySet<string> = new Set(Object.values(E));

/**
 * Registers one client event. Nothing from the wire is trusted: the payload is
 * parsed with its shared Zod schema and the ack is only called if it's a function.
 */
function on<S extends z.ZodType>(
  socket: AppSocket,
  event: keyof ClientToServerEvents,
  schema: S | null,
  handler: (payload: z.output<S>) => Result,
) {
  const listener = async (...args: unknown[]) => {
    const last = args.at(-1);
    const ack: Ack = typeof last === "function" ? (last as Ack) : () => {};
    let payload: z.output<S> = undefined as z.output<S>;
    if (schema) {
      const parsed = schema.safeParse(args[0]);
      if (!parsed.success) {
        return ack({ ok: false, error: parsed.error.issues[0]?.message ?? "Invalid request" });
      }
      payload = parsed.data;
    }
    try {
      ack(await handler(payload));
    } catch (error) {
      console.error(`[socket] ${event} failed`, error);
      ack({ ok: false, error: "Something went wrong on the game server" });
    }
  };
  socket.on(event, listener as never);
}

export function registerPlatformHandlers(socket: AppSocket, rooms: RoomManager) {
  on(socket, E.RoomJoin, roomJoinSchema, ({ code }) => rooms.join(socket, code));
  on(socket, E.RoomLeave, null, () => rooms.leave(socket));
  on(socket, E.PlayerReady, playerReadySchema, ({ ready }) => rooms.setReady(socket, ready));
  on(socket, E.RoomSettings, roomSettingsSchema, (settings) => rooms.updateSettings(socket, settings));
  on(socket, E.GameStart, null, () => rooms.start(socket));
  on(socket, E.GameAgain, null, () => rooms.playAgain(socket));
  on(socket, E.GameSync, null, () => rooms.syncGame(socket));
  on(socket, E.ChatMessage, chatSendSchema, ({ text }) => rooms.chat(socket, text));
  on(socket, E.Reaction, reactionSendSchema, ({ emoji }) => rooms.react(socket, emoji));

  // Every other event belongs to the running game: RoomManager hands it to the
  // room's GameModule, which validates the payload with its own Zod schema.
  socket.onAny((event: unknown, ...args: unknown[]) => {
    if (typeof event !== "string" || PLATFORM_EVENTS.has(event)) return;
    const last = args.at(-1);
    const ack = typeof last === "function" ? (last as Ack) : null;
    const payload = ack ? args.slice(0, -1)[0] : args[0];
    try {
      const result = rooms.gameEvent(socket, event, payload);
      ack?.(result);
    } catch (error) {
      console.error(`[socket] game event ${event} failed`, error);
      ack?.({ ok: false, error: "Something went wrong on the game server" });
    }
  });

  socket.on("disconnect", () => rooms.disconnect(socket));
}
