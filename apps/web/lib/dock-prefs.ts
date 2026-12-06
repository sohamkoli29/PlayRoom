import { z } from "zod";
import { CORNERS, type Corner, type PanelId, type Rect } from "./dock-geometry";

/**
 * What the dock remembers on this device: the bubble's corner, each panel's pin
 * state (only once the player has changed it, so phase defaults apply until
 * then) and each pinned window's position and size.
 */
export type DockPrefs = {
  corner: Corner;
  pinned: Partial<Record<PanelId, boolean>>;
  rects: Partial<Record<PanelId, Rect>>;
};

const KEY = "playroom:dock";

const rectSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  width: z.number().finite().positive(),
  height: z.number().finite().positive(),
});

const prefsSchema = z.object({
  corner: z.enum(CORNERS as [Corner, ...Corner[]]).catch("bottom-right"),
  pinned: z.object({ call: z.boolean().optional(), chat: z.boolean().optional() }).catch({}),
  rects: z.object({ call: rectSchema.optional(), chat: rectSchema.optional() }).catch({}),
});

export function defaultDockPrefs(): DockPrefs {
  return { corner: "bottom-right", pinned: {}, rects: {} };
}

/** Parses saved prefs; anything broken falls back to the defaults, field by field. */
export function parseDockPrefs(raw: string | null): DockPrefs {
  if (!raw) return defaultDockPrefs();
  try {
    const parsed = prefsSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : defaultDockPrefs();
  } catch {
    return defaultDockPrefs();
  }
}

export function loadDockPrefs(): DockPrefs {
  try {
    return parseDockPrefs(window.localStorage.getItem(KEY));
  } catch {
    // Private mode or blocked storage.
    return defaultDockPrefs();
  }
}

export function saveDockPrefs(prefs: DockPrefs): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // Storage full or blocked: the layout just won't be remembered.
  }
}
