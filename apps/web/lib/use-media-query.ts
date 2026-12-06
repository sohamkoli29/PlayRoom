"use client";

import { useSyncExternalStore } from "react";

/** Live result of a CSS media query; false during the server render. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Phones and tablets: the main pointer is a finger. */
export const TOUCH_QUERY = "(pointer: coarse)";

export function useIsTouch(): boolean {
  return useMediaQuery(TOUCH_QUERY);
}
