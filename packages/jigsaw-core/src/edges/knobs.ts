import type { Point } from "../types.ts";
import { classicKnob } from "./classic.ts";
import { p, shoulderIn, shoulderOut } from "./shoulders.ts";
import type { KnobDrawer, LocalSegment } from "./types.ts";

/**
 * Peanut: a neck, a first lobe, a pinch, then a bigger second lobe on top.
 * Built from joints with vertical (or mirrored) tangents so it stays smooth.
 */
export const peanutKnob: KnobDrawer = (slot, unit, rng) => {
  const w = 0.066 * rng.range(0.94, 1.06) * unit;
  const shift = rng.range(-0.025, 0.025) * unit;
  const pinch = rng.range(0.8, 0.95); // how narrow the waist is
  const mid = slot.centre + shift;
  // Left half, bottom to top; the right half mirrors it around `mid`.
  const neck = p(mid - 0.85 * w, 0.5 * w);
  const lobe1 = p(mid - 1.5 * w, 1.5 * w);
  const waist = p(mid - pinch * w, 2.45 * w);
  const lobe2 = p(mid - 1.55 * w, 3.35 * w);
  const top = p(mid, 4.3 * w);
  const m = (q: Point) => p(2 * mid - q.x, q.y);
  return [
    { c1: shoulderIn(slot, mid), c2: p(neck.x + 0.16 * w, neck.y - 0.4 * w), to: neck },
    { c1: p(neck.x - 0.2 * w, neck.y + 0.5 * w), c2: p(lobe1.x, lobe1.y - 0.45 * w), to: lobe1 },
    { c1: p(lobe1.x, lobe1.y + 0.5 * w), c2: p(waist.x, waist.y - 0.45 * w), to: waist },
    { c1: p(waist.x, waist.y + 0.45 * w), c2: p(lobe2.x, lobe2.y - 0.45 * w), to: lobe2 },
    { c1: p(lobe2.x, lobe2.y + 0.55 * w), c2: p(top.x - w, top.y), to: top },
    { c1: p(top.x + w, top.y), c2: m(p(lobe2.x, lobe2.y + 0.55 * w)), to: m(lobe2) },
    { c1: m(p(lobe2.x, lobe2.y - 0.45 * w)), c2: m(p(waist.x, waist.y + 0.45 * w)), to: m(waist) },
    { c1: m(p(waist.x, waist.y - 0.45 * w)), c2: m(p(lobe1.x, lobe1.y + 0.5 * w)), to: m(lobe1) },
    { c1: m(p(lobe1.x, lobe1.y - 0.45 * w)), c2: m(p(neck.x - 0.2 * w, neck.y + 0.5 * w)), to: m(neck) },
    { c1: m(p(neck.x + 0.16 * w, neck.y - 0.4 * w)), c2: shoulderOut(slot, mid), to: p(slot.b, 0) },
  ];
};

/** Round bubble: a short neck into a near-full circle (four arc segments). */
export const roundKnob: KnobDrawer = (slot, unit, rng) => {
  const r = 0.11 * rng.range(0.92, 1.08) * unit;
  const shift = rng.range(-0.03, 0.03) * unit;
  const neck = r * rng.range(0.5, 0.6); // half-width of the neck
  const mid = slot.centre + shift;
  const cy = 1.2 * r; // circle centre height
  // Neck points: where the circle meets x = mid ± neck, below its centre.
  const start = Math.atan2(-Math.sqrt(r * r - neck * neck), -neck);
  const end = Math.atan2(-Math.sqrt(r * r - neck * neck), neck);
  // Over the top: angles decrease from `start` (lower left) to `end` (lower right).
  const sweep = end - 2 * Math.PI - start;
  const at = (angle: number) => p(mid + r * Math.cos(angle), cy + r * Math.sin(angle));
  const arcs: LocalSegment[] = [];
  const parts = 4;
  const step = sweep / parts;
  const k = (4 / 3) * Math.tan(step / 4); // standard arc-to-cubic factor
  for (let i = 0; i < parts; i++) {
    const a0 = start + step * i;
    const a1 = a0 + step;
    const from = at(a0);
    const to = at(a1);
    arcs.push({
      c1: p(from.x - k * r * Math.sin(a0), from.y + k * r * Math.cos(a0)),
      c2: p(to.x + k * r * Math.sin(a1), to.y - k * r * Math.cos(a1)),
      to,
    });
  }
  // Shoulders end tangent to the circle, so the neck curls in smoothly.
  const left = at(start);
  const right = at(end);
  const lead = 0.4 * r;
  const tangentIn = { x: Math.sin(start), y: -Math.cos(start) }; // direction of travel at `start`
  const tangentOut = { x: Math.sin(end), y: -Math.cos(end) };
  return [
    { c1: shoulderIn(slot, mid), c2: p(left.x - tangentIn.x * lead, left.y - tangentIn.y * lead), to: left },
    ...arcs,
    { c1: p(right.x + tangentOut.x * lead, right.y + tangentOut.y * lead), c2: shoulderOut(slot, mid), to: p(slot.b, 0) },
  ];
};

/** Square: a straight cut, no knob. No random draws. */
export const straightLine = (from: number, to: number): LocalSegment[] => [
  { c1: p(from + (to - from) / 3, 0), c2: p(from + (2 * (to - from)) / 3, 0), to: p(to, 0) },
];

/**
 * Weave: no knob, the whole slot bulges as one smooth hump (height about a
 * fifth of the cell). With the checkerboard directions from generate.ts, each
 * piece gets a pinched waist on one axis and round ends on the other.
 */
export const weaveBump: KnobDrawer = (slot, unit, rng) => {
  const length = slot.b - slot.a;
  const d = 0.2 * rng.range(0.9, 1.1) * Math.min(unit, length);
  const mid = (slot.a + slot.b) / 2 + rng.range(-0.04, 0.04) * length;
  const left = mid - slot.a;
  const right = slot.b - mid;
  return [
    { c1: p(slot.a + 0.3 * left, 0.55 * d), c2: p(mid - 0.42 * left, d), to: p(mid, d) },
    { c1: p(mid + 0.42 * right, d), c2: p(slot.b - 0.3 * right, 0.55 * d), to: p(slot.b, 0) },
  ];
};

export const KNOBS = { classic: classicKnob, peanut: peanutKnob, round: roundKnob } as const;
export type KnobShape = keyof typeof KNOBS;
export const MIXED_CHOICES: readonly KnobShape[] = ["classic", "peanut", "round"];
