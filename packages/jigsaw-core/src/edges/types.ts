import type { Rng } from "../rng.ts";
import type { CubicSegment } from "../types.ts";

/**
 * Edge shapes are drawn in the edge's local frame: `x` runs along the edge from
 * 0 to its length and `y` is the knob's height (positive = the bulge side).
 * warp.ts then maps them onto the real, possibly curved or jittered, cut line.
 */
export type LocalSegment = CubicSegment;

/** Where one knob sits on an edge: it is drawn from (a, 0) to (b, 0) around `centre`. */
export type KnobSlot = { a: number; b: number; centre: number };

/**
 * Draws one knob in local units. `unit` is the knob's scale (about a cell's
 * shorter side; smaller with two knobs per edge). Each drawer takes the same
 * number of random draws every time, so the shapes are reproducible.
 */
export type KnobDrawer = (slot: KnobSlot, unit: number, rng: Rng) => LocalSegment[];
