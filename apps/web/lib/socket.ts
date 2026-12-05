"use client";

import { useEffect, useMemo, useRef } from "react";
import { io, type Socket } from "socket.io-client";
import {
  PlatformEvents as E,
  type AckResponse,
  type ClientToServerEvents,
  type ReactionEmoji,
  type ServerToClientEvents,
  type SocketTokenResponse,
} from "@playroom/shared";
import type { GameChannel } from "@/games/types";
import { postJson } from "@/lib/post-json";
import { useRoomStore } from "@/store/room-store";

export type RoomSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
type TimedSocket = ReturnType<RoomSocket["timeout"]>;

const GAME_SERVER_URL = process.env.NEXT_PUBLIC_GAME_SERVER_URL ?? "http://localhost:4000";
const WAKING_AFTER_MS = 3_000;
const ACK_TIMEOUT_MS = 8_000;

type TokenResult = { token: string } | { error: string };

async function fetchToken(code: string): Promise<TokenResult> {
  const result = await postJson<SocketTokenResponse>("/api/socket-token", { code });
  return result.ok ? { token: result.data.token } : { error: result.error };
}

/**
 * Connects this tab to the room on the game server and keeps the room store
 * (store/room-store.ts) in sync. Returns the actions the lobby can take.
 */
export function useRoomSocket(code: string, selfId: string) {
  const socketRef = useRef<RoomSocket | null>(null);
  const leavingRef = useRef(false);
  // Game views subscribe here, so they can listen before or after the socket exists.
  const gameHandlersRef = useRef(new Map<string, Set<(payload: unknown) => void>>());

  useEffect(() => {
    const store = useRoomStore.getState();
    store.reset();
    let tokenError: string | null = null;
    let joinedOnce = false;

    const socket: RoomSocket = io(GAME_SERVER_URL, {
      // A callback, so every connect and reconnect fetches a fresh 5-minute token.
      auth: (send) => {
        void fetchToken(code).then((result) => {
          tokenError = "error" in result ? result.error : null;
          send("token" in result ? { token: result.token } : {});
        });
      },
      reconnectionDelayMax: 5_000,
    });
    socketRef.current = socket;

    const wakingTimer = setTimeout(() => {
      if (useRoomStore.getState().connection === "connecting") store.setConnection("waking");
    }, WAKING_AFTER_MS);

    socket.on("connect", async () => {
      try {
        const ack = await socket.timeout(ACK_TIMEOUT_MS).emitWithAck(E.RoomJoin, { code });
        if (!ack.ok) {
          store.setConnection("error", ack.error);
          socket.disconnect();
          return;
        }
        joinedOnce = true;
        store.setConnection("connected");
      } catch {
        // No answer in time: drop this connection and let Socket.IO retry.
        socket.disconnect().connect();
      }
    });

    socket.on("connect_error", () => {
      // `active` is false when the server's auth middleware refused the handshake;
      // otherwise it's a network error and Socket.IO keeps retrying by itself.
      if (!socket.active) {
        store.setConnection("error", tokenError ?? "The game server refused the connection");
      }
    });

    socket.on("disconnect", (reason) => {
      if (leavingRef.current || useRoomStore.getState().connection === "left") return;
      if (reason === "io server disconnect") {
        // The server detached us (we left from another tab); player:left says so too.
        store.setConnection("left");
      } else if (socket.active) {
        store.setConnection(joinedOnce ? "reconnecting" : "connecting");
      }
    });

    socket.on(E.RoomState, (state) => store.setRoom(state));
    socket.on(E.ChatMessage, (message) => store.addMessage(message));
    socket.on(E.Reaction, (reaction) => store.addReaction(reaction));
    // Anything that isn't a platform event is for the running game's view.
    socket.onAny((event: string, payload: unknown) => {
      gameHandlersRef.current.get(event)?.forEach((handler) => handler(payload));
    });
    socket.on(E.PlayerLeft, ({ userId }) => {
      if (userId === selfId && !leavingRef.current) store.setConnection("left");
    });

    return () => {
      clearTimeout(wakingTimer);
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [code, selfId]);

  return useMemo(() => {
    async function call(send: (socket: TimedSocket) => Promise<AckResponse>): Promise<AckResponse> {
      const socket = socketRef.current;
      if (!socket?.connected) return { ok: false, error: "Not connected to the game server" };
      try {
        return await send(socket.timeout(ACK_TIMEOUT_MS));
      } catch {
        return { ok: false, error: "The game server didn't answer in time" };
      }
    }

    // The running game's link to the game server: its own events, no platform ones.
    const game: GameChannel = {
      send: (event, payload) => {
        const socket = socketRef.current as Socket | null;
        if (!socket?.connected) return;
        if (payload === undefined) socket.emit(event);
        else socket.emit(event, payload);
      },
      on: (event, handler) => {
        const handlers = gameHandlersRef.current;
        const set = handlers.get(event) ?? new Set();
        set.add(handler);
        handlers.set(event, set);
        return () => {
          set.delete(handler);
        };
      },
      sync: () => call((s) => s.emitWithAck(E.GameSync)),
    };

    return {
      game,
      setReady: (ready: boolean) => call((s) => s.emitWithAck(E.PlayerReady, { ready })),
      updateSettings: (settings: Record<string, unknown>) =>
        call((s) => s.emitWithAck(E.RoomSettings, settings)),
      startGame: () => call((s) => s.emitWithAck(E.GameStart)),
      playAgain: () => call((s) => s.emitWithAck(E.GameAgain)),
      sendChat: (text: string) => call((s) => s.emitWithAck(E.ChatMessage, { text })),
      react: (emoji: ReactionEmoji) => call((s) => s.emitWithAck(E.Reaction, { emoji })),
      /** room:leave over the socket; falls back to the REST route if that fails. */
      leave: async (): Promise<AckResponse> => {
        leavingRef.current = true;
        const viaSocket = await call((s) => s.emitWithAck(E.RoomLeave));
        if (viaSocket.ok) return viaSocket;
        const viaApi = await postJson<{ ok: true }>(`/api/rooms/${code}/leave`);
        if (viaApi.ok) return { ok: true };
        leavingRef.current = false;
        return { ok: false, error: viaApi.error };
      },
      retry: () => {
        const socket = socketRef.current;
        if (!socket) return;
        useRoomStore.getState().setConnection("connecting");
        socket.connect();
      },
    };
  }, [code]);
}

export type RoomActions = ReturnType<typeof useRoomSocket>;
