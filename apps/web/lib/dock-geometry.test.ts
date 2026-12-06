import { describe, expect, it } from "vitest";
import {
  BUBBLE_SIZE,
  EDGE,
  PANEL_LIMITS,
  avoidShift,
  clampRect,
  cornerPosition,
  defaultPinnedRects,
  dockFootprint,
  nearestCorner,
  overlaps,
  popoverRect,
  resizedRect,
} from "./dock-geometry";
import { defaultDockPrefs, parseDockPrefs } from "./dock-prefs";

const desktop = { width: 1440, height: 900 };
const phone = { width: 390, height: 844, safeBottom: 34 };

describe("nearestCorner", () => {
  it("picks the quadrant the bubble is dropped in", () => {
    expect(nearestCorner({ x: 100, y: 100 }, desktop)).toBe("top-left");
    expect(nearestCorner({ x: 1300, y: 120 }, desktop)).toBe("top-right");
    expect(nearestCorner({ x: 200, y: 800 }, desktop)).toBe("bottom-left");
    expect(nearestCorner({ x: 1400, y: 880 }, desktop)).toBe("bottom-right");
  });
});

describe("cornerPosition", () => {
  it("tucks the bubble into the corner with an even margin", () => {
    const size = { width: BUBBLE_SIZE, height: BUBBLE_SIZE };
    expect(cornerPosition("bottom-right", desktop, size)).toEqual({
      x: 1440 - EDGE - BUBBLE_SIZE,
      y: 900 - EDGE - BUBBLE_SIZE,
    });
    expect(cornerPosition("top-left", desktop, size)).toEqual({ x: EDGE, y: EDGE });
  });

  it("stays above a phone's home bar", () => {
    const at = cornerPosition("bottom-right", phone, { width: BUBBLE_SIZE, height: BUBBLE_SIZE });
    expect(at.y + BUBBLE_SIZE).toBe(844 - EDGE - 34);
  });
});

describe("avoidShift", () => {
  const box = dockFootprint("bottom-right", desktop, false);

  it("does nothing when nothing is in the way", () => {
    expect(avoidShift(box, [{ x: 0, y: 0, width: 200, height: 200 }], "bottom-right", desktop)).toBe(0);
  });

  it("slides a bottom bubble up above the scoreboard", () => {
    const scoreboard = { x: 1180, y: 700, width: 256, height: 190 };
    const shift = avoidShift(box, [scoreboard], "bottom-right", desktop);
    expect(shift).toBeLessThan(0);
    expect(overlaps({ ...box, y: box.y + shift }, scoreboard)).toBe(false);
  });

  it("slides a top bubble down below the timer", () => {
    const top = dockFootprint("top-left", desktop, true);
    const timer = { x: 0, y: 0, width: 300, height: 60 };
    const shift = avoidShift(top, [timer], "top-left", desktop);
    expect(shift).toBeGreaterThan(0);
    expect(overlaps({ ...top, y: top.y + shift }, timer)).toBe(false);
  });

  it("clears two stacked obstacles", () => {
    const a = { x: 1300, y: 800, width: 140, height: 100 };
    const b = { x: 1300, y: 700, width: 140, height: 90 };
    const shift = avoidShift(box, [a, b], "bottom-right", desktop);
    const moved = { ...box, y: box.y + shift };
    expect(overlaps(moved, a) || overlaps(moved, b)).toBe(false);
  });

  it("never pushes the bubble off screen", () => {
    const wall = { x: 0, y: 0, width: 1440, height: 900 };
    const shift = avoidShift(box, [wall], "bottom-right", desktop);
    expect(box.y + shift).toBeGreaterThanOrEqual(8);
  });
});

describe("clampRect and resizedRect", () => {
  it("pulls a window dragged off screen back inside", () => {
    const r = clampRect({ x: 1400, y: -50, width: 300, height: 200 }, desktop);
    expect(r.x + r.width).toBeLessThanOrEqual(desktop.width - 8);
    expect(r.y).toBe(8);
  });

  it("keeps a resized window within its limits", () => {
    const start = { x: 100, y: 100, width: 300, height: 300 };
    const small = resizedRect(start, -1000, -1000, desktop, "chat");
    expect(small.width).toBe(PANEL_LIMITS.chat.min.width);
    expect(small.height).toBe(PANEL_LIMITS.chat.min.height);
    const big = resizedRect(start, 5000, 5000, desktop, "call");
    expect(big.width).toBe(PANEL_LIMITS.call.max.width);
    expect(big.y + big.height).toBeLessThanOrEqual(desktop.height - 8);
  });
});

describe("default windows and popovers", () => {
  it("stacks the two pinned windows in a column on the bubble's side without overlapping", () => {
    const { call, chat } = defaultPinnedRects("bottom-right", desktop);
    expect(overlaps(call, chat)).toBe(false);
    expect(call.x + call.width).toBe(desktop.width - EDGE);
    const bubble = dockFootprint("bottom-right", desktop, false);
    expect(overlaps(chat, bubble)).toBe(false);
  });

  it("opens a popover beside the bubble, facing the screen", () => {
    const bubble = {
      ...cornerPosition("bottom-left", desktop, { width: BUBBLE_SIZE, height: BUBBLE_SIZE }),
      width: BUBBLE_SIZE,
      height: BUBBLE_SIZE,
    };
    const pop = popoverRect("bottom-left", bubble, desktop, { width: 360, height: 460 });
    expect(pop.x).toBeGreaterThan(bubble.x + bubble.width);
    expect(pop.y + pop.height).toBe(bubble.y + bubble.height);
  });
});

describe("parseDockPrefs", () => {
  it("falls back to defaults for missing or broken data", () => {
    expect(parseDockPrefs(null)).toEqual(defaultDockPrefs());
    expect(parseDockPrefs("{not json")).toEqual(defaultDockPrefs());
  });

  it("keeps good fields and drops bad ones", () => {
    const prefs = parseDockPrefs(
      JSON.stringify({ corner: "top-left", pinned: { chat: true }, rects: { call: { x: 1, y: 2, width: "wide" } } }),
    );
    expect(prefs.corner).toBe("top-left");
    expect(prefs.pinned).toEqual({ chat: true });
    expect(prefs.rects).toEqual({});
  });

  it("rejects an unknown corner", () => {
    expect(parseDockPrefs(JSON.stringify({ corner: "middle" })).corner).toBe("bottom-right");
  });
});
