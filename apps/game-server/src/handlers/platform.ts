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
  on(socket, E.ChatMessage, chatSendSchema, ({ text }) => rooms.chat(socket, text));
  on(socket, E.Reaction, reactionSendSchema, ({ emoji }) => rooms.react(socket, emoji));

  socket.on("disconnect", () => rooms.disconnect(socket));
}
