import { NotYetSupportedError } from "../errors.ts";
import type { CubicSegment } from "../types.ts";
import { edgeFrame, type EdgeShape } from "./types.ts";

const TAB = 0.1; // knob scale, as a share of the cell size
const JITTER = 0.04; // seeded wobble of the knob's position, height and neck

/**
 * The classic rounded knob: three cubic Béziers (shoulder, head, shoulder),
 * with a slight seeded change in size, offset and neck tilt on every edge.
 * Same construction as the well-known open-source "jigsaw generator" curves.
 */
export const classicEdge: EdgeShape = (input) => {
  if (input.knobsPerEdge !== 1) throw new NotYetSupportedError("Two knobs per edge");
  const { rng, size } = input;
  const { length, point } = edgeFrame(input);

  // Fixed draw order keeps the RNG sequence, and so the shapes, reproducible.
  const t = TAB * rng.range(0.92, 1.08) * size;
  const shift = rng.range(-JITTER, JITTER) * size; // knob centre along the edge
  const lift = rng.range(-JITTER, JITTER) * size; // knob height
  const tilt = rng.range(-JITTER, JITTER) * size; // neck lean

  const mid = length / 2 + shift;
  const p = (along: number, across: number) => point(along, across);

  const segments: CubicSegment[] = [
    { c1: p(0.2 * length, 0), c2: p(mid + tilt, -t + lift), to: p(mid - t, t + lift) },
    { c1: p(mid - 2 * t - tilt, 3 * t + lift), c2: p(mid + 2 * t - tilt, 3 * t + lift), to: p(mid + t, t + lift) },
    { c1: p(mid + tilt, -t + lift), c2: p(0.8 * length, 0), to: p(length, 0) },
  ];
  return segments;
};
