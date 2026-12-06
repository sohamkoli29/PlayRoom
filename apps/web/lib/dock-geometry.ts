// Pure layout maths for the communication dock (components/dock): corners,
// clamping, default window spots and keeping clear of the scoreboard and timer.
// No DOM access here, so it is unit tested in lib/dock-geometry.test.ts.

export type Corner = "top-left" | "top-right" | "bottom-left" | "bottom-right";
export const CORNERS: readonly Corner[] = ["top-left", "top-right", "bottom-left", "bottom-right"];

export type PanelId = "call" | "chat";
export const PANEL_IDS: readonly PanelId[] = ["call", "chat"];

export type Rect = { x: number; y: number; width: number; height: number };
export type Size = { width: number; height: number };
/** Viewport size plus the space a phone's home bar or notch takes at the bottom. */
export type Viewport = Size & { safeBottom?: number };

export const BUBBLE_SIZE = 56;
export const SUB_BUBBLE_SIZE = 48;
export const EDGE = 16;
export const GAP = 12;
/** Top band kept for the site header, so default windows start below it. */
export const HEADER_SPACE = 72;

/** Size limits for pinned windows, per panel. */
export const PANEL_LIMITS: Record<PanelId, { min: Size; max: Size; initial: Size }> = {
  call: { min: { width: 260, height: 200 }, max: { width: 760, height: 720 }, initial: { width: 352, height: 340 } },
  chat: { min: { width: 260, height: 240 }, max: { width: 560, height: 760 }, initial: { width: 352, height: 420 } },
};

export function isTop(corner: Corner): boolean {
  return corner.startsWith("top");
}

export function isLeft(corner: Corner): boolean {
  return corner.endsWith("left");
}

/** Which corner a point is closest to: the viewport's quadrant it falls in. */
export function nearestCorner(point: { x: number; y: number }, viewport: Size): Corner {
  const top = point.y < viewport.height / 2;
  const left = point.x < viewport.width / 2;
  return `${top ? "top" : "bottom"}-${left ? "left" : "right"}`;
}

/** Top-left of a box of `size` tucked into `corner`. */
export function cornerPosition(corner: Corner, viewport: Viewport, size: Size, edge = EDGE): { x: number; y: number } {
  const bottomEdge = edge + (viewport.safeBottom ?? 0);
  return {
    x: isLeft(corner) ? edge : viewport.width - edge - size.width,
    y: isTop(corner) ? edge : viewport.height - bottomEdge - size.height,
  };
}

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

/** Keeps a window's size within its limits and the viewport, and the whole window on screen. */
export function clampRect(rect: Rect, viewport: Size, limits?: { min: Size; max: Size }): Rect {
  const maxW = Math.min(limits?.max.width ?? Infinity, viewport.width - 2 * 8);
  const maxH = Math.min(limits?.max.height ?? Infinity, viewport.height - 2 * 8);
  const width = clamp(rect.width, Math.min(limits?.min.width ?? 0, maxW), maxW);
  const height = clamp(rect.height, Math.min(limits?.min.height ?? 0, maxH), maxH);
  return {
    width,
    height,
    x: clamp(rect.x, 8, viewport.width - 8 - width),
    y: clamp(rect.y, 8, viewport.height - 8 - height),
  };
}

/**
 * How far to slide the bubble (and its sub-bubbles) up or down so `box` clears
 * every rect in `avoid`. Bottom corners slide up, top corners slide down; the
 * result never pushes the box off screen.
 */
export function avoidShift(box: Rect, avoid: readonly Rect[], corner: Corner, viewport: Size): number {
  const down = isTop(corner);
  let shift = 0;
  // A few passes: clearing one rect can land the box on another.
  for (let pass = 0; pass < 4; pass++) {
    const moved = { ...box, y: box.y + shift };
    const hit = avoid.find((r) => overlaps(moved, r));
    if (!hit) break;
    shift = down ? hit.y + hit.height + GAP - box.y : hit.y - GAP - box.height - box.y;
  }
  const minShift = 8 - box.y;
  const maxShift = viewport.height - 8 - box.height - box.y;
  return clamp(shift, minShift, maxShift);
}

/** The area the bubble and its expanded sub-bubbles take up, for collision checks. */
export function dockFootprint(corner: Corner, viewport: Viewport, expanded: boolean): Rect {
  const at = cornerPosition(corner, viewport, { width: BUBBLE_SIZE, height: BUBBLE_SIZE });
  const extra = expanded ? 2 * (SUB_BUBBLE_SIZE + GAP) : 0;
  return {
    x: at.x,
    y: isTop(corner) ? at.y : at.y - extra,
    width: BUBBLE_SIZE,
    height: BUBBLE_SIZE + extra,
  };
}

/**
 * Where an unpinned panel (a popover) opens: beside the bubble, on the side that
 * faces the middle of the screen, lined up with the bubble's edge.
 */
export function popoverRect(corner: Corner, bubble: Rect, viewport: Size, size: Size): Rect {
  const width = Math.min(size.width, viewport.width - 2 * EDGE);
  const height = Math.min(size.height, viewport.height - 2 * EDGE);
  const x = isLeft(corner) ? bubble.x + bubble.width + GAP : bubble.x - GAP - width;
  const y = isTop(corner) ? bubble.y : bubble.y + bubble.height - height;
  return clampRect({ x, y, width, height }, viewport);
}

/**
 * First-time spots for pinned windows: a column on the bubble's side of the
 * screen, the call on top and the chat below it, clear of the bubble.
 */
export function defaultPinnedRects(corner: Corner, viewport: Viewport): Record<PanelId, Rect> {
  const width = Math.min(PANEL_LIMITS.call.initial.width, viewport.width - 2 * EDGE);
  const x = isLeft(corner) ? EDGE : viewport.width - EDGE - width;
  // Leave the bubble's row free at its end of the column.
  const bubbleRow = BUBBLE_SIZE + GAP;
  const top = HEADER_SPACE + (isTop(corner) ? bubbleRow : 0);
  const bottom = viewport.height - EDGE - (viewport.safeBottom ?? 0) - (isTop(corner) ? 0 : bubbleRow);
  const space = Math.max(0, bottom - top);
  const callH = Math.min(PANEL_LIMITS.call.initial.height, Math.round(space * 0.45));
  const call = { x, y: top, width, height: callH };
  const chat = { x, y: top + callH + GAP, width, height: Math.max(0, bottom - (top + callH + GAP)) };
  return {
    call: clampRect(call, viewport, PANEL_LIMITS.call),
    chat: clampRect(chat, viewport, PANEL_LIMITS.chat),
  };
}

/** A window dragged by (dx, dy), kept on screen. */
export function movedRect(rect: Rect, dx: number, dy: number, viewport: Size): Rect {
  return clampRect({ ...rect, x: rect.x + dx, y: rect.y + dy }, viewport);
}

/** A window resized from its bottom-right corner by (dx, dy), within its limits. */
export function resizedRect(rect: Rect, dx: number, dy: number, viewport: Size, panel: PanelId): Rect {
  const { min, max } = PANEL_LIMITS[panel];
  const width = clamp(rect.width + dx, min.width, Math.min(max.width, viewport.width - 8 - rect.x));
  const height = clamp(rect.height + dy, min.height, Math.min(max.height, viewport.height - 8 - rect.y));
  return { ...rect, width, height };
}
