"use client";

import { useEffect } from "react";

const GAME_SERVER_URL = process.env.NEXT_PUBLIC_GAME_SERVER_URL ?? "http://localhost:4000";
const PING_EVERY_MS = 5 * 60 * 1000;
const STORAGE_KEY = "playroom:warm-ping";

/**
 * Render's free plan sleeps the game server after 15 idle minutes and takes about
 * a minute to wake. A background ping from the landing and catalogue pages starts
 * that wake-up early, so it's usually awake by the time a room is created.
 */
export function WarmGameServer() {
  useEffect(() => {
    try {
      const last = Number(sessionStorage.getItem(STORAGE_KEY) ?? 0);
      if (Date.now() - last < PING_EVERY_MS) return;
      sessionStorage.setItem(STORAGE_KEY, String(Date.now()));
    } catch {
      // Storage blocked: ping anyway.
    }
    // no-cors: we never read the answer, the request alone wakes the server.
    fetch(`${GAME_SERVER_URL}/health`, { mode: "no-cors", cache: "no-store" }).catch(() => {});
  }, []);
  return null;
}
