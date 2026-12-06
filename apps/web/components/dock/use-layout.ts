"use client";

import { useEffect, useState } from "react";
import type { Rect, Viewport } from "@/lib/dock-geometry";

export { useMediaQuery } from "@/lib/use-media-query";

/** Phones get bottom sheets and mini views instead of floating windows. */
export const MOBILE_QUERY = "(max-width: 767px)";

/** Height of the phone's home-indicator area (env(safe-area-inset-bottom)), in px. */
function readSafeBottom(): number {
  const probe = document.createElement("div");
  probe.style.cssText =
    "position:fixed;bottom:0;height:env(safe-area-inset-bottom,0px);visibility:hidden;pointer-events:none";
  document.body.appendChild(probe);
  const height = probe.getBoundingClientRect().height;
  probe.remove();
  return height;
}

/** The visible viewport, kept up to date on resize and rotation. Null until mounted. */
export function useViewport(): Viewport | null {
  const [viewport, setViewport] = useState<Viewport | null>(null);
  useEffect(() => {
    const read = () =>
      setViewport({
        width: document.documentElement.clientWidth,
        height: window.innerHeight,
        safeBottom: readSafeBottom(),
      });
    read();
    window.addEventListener("resize", read);
    window.addEventListener("orientationchange", read);
    return () => {
      window.removeEventListener("resize", read);
      window.removeEventListener("orientationchange", read);
    };
  }, []);
  return viewport;
}

/**
 * Screen rects of everything the dock must never cover (elements marked
 * `data-dock-avoid`: the scoreboard and the timer). Re-read on scroll, resize
 * and DOM changes, at most once a frame.
 */
export function useAvoidRects(): Rect[] {
  const [rects, setRects] = useState<Rect[]>([]);
  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      const next = [...document.querySelectorAll<HTMLElement>("[data-dock-avoid]")]
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.height > 0)
        .map((r) => ({ x: r.x, y: r.y, width: r.width, height: r.height }));
      setRects((prev) => (sameRects(prev, next) ? prev : next));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    read();
    window.addEventListener("scroll", schedule, { passive: true, capture: true });
    window.addEventListener("resize", schedule);
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    // Layout can also shift without DOM changes (fonts, images): a slow safety poll.
    const poll = setInterval(schedule, 1000);
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(poll);
      observer.disconnect();
      window.removeEventListener("scroll", schedule, { capture: true });
      window.removeEventListener("resize", schedule);
    };
  }, []);
  return rects;
}

function sameRects(a: Rect[], b: Rect[]): boolean {
  return (
    a.length === b.length &&
    a.every((r, i) => {
      const o = b[i]!;
      return (
        Math.round(r.x) === Math.round(o.x) &&
        Math.round(r.y) === Math.round(o.y) &&
        Math.round(r.width) === Math.round(o.width) &&
        Math.round(r.height) === Math.round(o.height)
      );
    })
  );
}
