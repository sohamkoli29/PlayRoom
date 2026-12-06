"use client";

import { EDGE, PANEL_IDS, PANEL_LIMITS, isLeft } from "@/lib/dock-geometry";
import { isPinned, useDockStore } from "@/store/dock-store";
import { useMediaQuery } from "./use-layout";

/**
 * In the lobby and on the results screen, pinned windows sit in a column on the
 * bubble's side of a wide screen. This returns the padding the page should keep
 * free for that column, so the windows don't cover the page's content.
 */
export function useDockGutter(): { paddingLeft?: number; paddingRight?: number } {
  const wide = useMediaQuery("(min-width: 1024px)");
  const prefs = useDockStore((s) => s.prefs);
  const phase = useDockStore((s) => s.phase);
  if (!wide || phase === "playing") return {};
  if (!PANEL_IDS.some((panel) => isPinned(prefs, phase, panel))) return {};
  const width = PANEL_LIMITS.call.initial.width + 2 * EDGE;
  return isLeft(prefs.corner) ? { paddingLeft: width } : { paddingRight: width };
}
