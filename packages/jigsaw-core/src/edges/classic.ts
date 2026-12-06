import { p, shoulderIn, shoulderOut } from "./shoulders.ts";
import type { KnobDrawer } from "./types.ts";

/**
 * The classic rounded knob: three cubic Béziers (shoulder, head, shoulder), with
 * a slight seeded change in size, offset and neck tilt on every edge. Same
 * construction as the well-known open-source "jigsaw generator" curves.
 */
export const classicKnob: KnobDrawer = (slot, unit, rng) => {
  const t = 0.1 * rng.range(0.92, 1.08) * unit;
  const shift = rng.range(-0.04, 0.04) * unit; // knob centre along the edge
  const lift = rng.range(-0.04, 0.04) * unit; // knob height
  const tilt = rng.range(-0.04, 0.04) * unit; // neck lean
  const mid = slot.centre + shift;
  return [
    { c1: shoulderIn(slot, mid), c2: p(mid + tilt, -t + lift), to: p(mid - t, t + lift) },
    { c1: p(mid - 2 * t - tilt, 3 * t + lift), c2: p(mid + 2 * t - tilt, 3 * t + lift), to: p(mid + t, t + lift) },
    { c1: p(mid + tilt, -t + lift), c2: shoulderOut(slot, mid), to: p(slot.b, 0) },
  ];
};
