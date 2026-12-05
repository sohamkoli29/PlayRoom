"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// TODO(M4): replace this polling with Socket.IO `room:state` updates from the game server.
export function AutoRefresh({ intervalMs = 5000 }: { intervalMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      // Skip hidden tabs so a backgrounded lobby doesn't keep querying Neon.
      if (document.visibilityState === "visible") router.refresh();
    }, intervalMs);
    return () => clearInterval(timer);
  }, [router, intervalMs]);
  return null;
}
