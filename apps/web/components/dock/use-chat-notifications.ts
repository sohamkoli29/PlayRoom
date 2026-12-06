"use client";

import { useEffect, useRef } from "react";
import { playSound } from "@/lib/sounds";
import { useDockStore } from "@/store/dock-store";
import { useRoomStore } from "@/store/room-store";

/**
 * Counts chat messages from others that arrived while the chat panel was closed,
 * flashes a one-line preview of the latest, and plays the chat sound. Opening
 * the chat (popover, sheet or pinned window) clears both.
 */
export function useChatNotifications(youId: string, chatVisible: boolean) {
  const messages = useRoomStore((s) => s.messages);
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    const dock = useDockStore.getState();
    // The first run only records what's already there (history after a reconnect).
    const fresh = seen.current ? messages.filter((m) => !seen.current!.has(m.id) && m.userId !== youId) : [];
    // The store keeps the last 200 messages, so this set stays small.
    seen.current = new Set(messages.map((m) => m.id));
    if (fresh.length === 0) return;
    playSound("chat", chatVisible ? 0.4 : 0.7);
    if (chatVisible) return;
    const latest = fresh[fresh.length - 1]!;
    dock.setUnread(dock.unread + fresh.length);
    dock.setPreview({ id: latest.id, name: latest.name, text: latest.text });
  }, [messages, youId, chatVisible]);

  useEffect(() => {
    if (!chatVisible) return;
    const dock = useDockStore.getState();
    dock.setUnread(0);
    dock.setPreview(null);
  }, [chatVisible]);
}
