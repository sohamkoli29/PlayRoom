"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { UNAVAILABLE_MESSAGE } from "@/components/call/call-provider";
import { playSound } from "@/lib/sounds";
import { useCallStore } from "@/store/call-store";
import { useRoomStore, type ConnectionStatus } from "@/store/room-store";

/**
 * Room-wide sounds and failure toasts: the join chime, players joining or
 * leaving, the game-server connection dropping and coming back, and the video
 * call becoming unavailable.
 */
export function useRoomFeedback(youId: string) {
  const connection = useRoomStore((s) => s.connection);
  const players = useRoomStore((s) => s.room?.players);
  const callPhase = useCallStore((s) => s.phase);
  const callNotice = useCallStore((s) => s.notice);
  const lastConnection = useRef<ConnectionStatus>(connection);
  const online = useRef<Set<string> | null>(null);

  useEffect(() => {
    const before = lastConnection.current;
    lastConnection.current = connection;
    if (connection === "connected" && before !== "connected") {
      if (before === "reconnecting") toast.success("Back online", { id: "socket" });
      else playSound("join");
    } else if (connection === "reconnecting" && before === "connected") {
      toast.warning("Lost the connection to the game server. Reconnecting…", { id: "socket" });
    }
  }, [connection]);

  useEffect(() => {
    if (!players) return;
    const now = new Set(players.filter((p) => p.online && p.id !== youId).map((p) => p.id));
    const prev = online.current;
    online.current = now;
    if (!prev) return;
    if ([...now].some((id) => !prev.has(id))) playSound("playerJoined", 0.7);
    else if ([...prev].some((id) => !now.has(id))) playSound("playerLeft", 0.7);
  }, [players, youId]);

  useEffect(() => {
    if (callPhase !== "unavailable") return;
    toast.error(UNAVAILABLE_MESSAGE, { id: "livekit", description: callNotice ?? undefined });
  }, [callPhase, callNotice]);
}
