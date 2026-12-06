import type { CubicSegment, Point } from "../types.ts";
import type { LocalSegment } from "./types.ts";

/** A gentle seeded wave across a cut line: a1·sin(πs) + a2·sin(2πs), in board units. */
export type Wave = { a1: number; a2: number };
export const FLAT: Wave = { a1: 0, a2: 0 };

export type EdgeFrame = {
  from: Point;
  to: Point;
  /** Unit vector across the straight line, on the side a +1 knob bulges. */
  normal: Point;
  direction: 1 | -1;
  wave: Wave;
};

/**
 * Maps local edge coordinates onto the real cut: `x` runs along the (possibly
 * waved) line and `y` goes along that line's own normal, flipped by `direction`.
 * Knobs therefore follow a curved or jittered edge instead of a straight one.
 */
export function edgeMapper(frame: EdgeFrame) {
  const { from, to, normal, direction, wave } = frame;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  const flat = wave.a1 === 0 && wave.a2 === 0;
  const map = (q: Point): Point => {
    const s = q.x / length;
    const w = wave.a1 * Math.sin(Math.PI * s) + wave.a2 * Math.sin(2 * Math.PI * s);
    // d(base)/ds = (dx, dy) + normal · w'(s); the knob axis is its perpendicular.
    const dw = wave.a1 * Math.PI * Math.cos(Math.PI * s) + wave.a2 * 2 * Math.PI * Math.cos(2 * Math.PI * s);
    const tx = dx + normal.x * dw;
    const ty = dy + normal.y * dw;
    const tl = Math.hypot(tx, ty);
    let nx = -ty / tl;
    let ny = tx / tl;
    if (nx * normal.x + ny * normal.y < 0) {
      nx = -nx;
      ny = -ny;
    }
    const across = q.y * direction;
    return {
      x: from.x + dx * s + normal.x * w + nx * across,
      y: from.y + dy * s + normal.y * w + ny * across,
    };
  };
  return { length, flat, map };
}

/** Maps local segments onto the cut, splitting long ones first so curves follow the wave closely. */
export function warpSegments(local: LocalSegment[], frame: EdgeFrame): CubicSegment[] {
  const { length, flat, map } = edgeMapper(frame);
  const pieces = flat ? local : subdivide(local, length / 10);
  const out: CubicSegment[] = pieces.map((s) => ({ c1: map(s.c1), c2: map(s.c2), to: map(s.to) }));
  // The last point is exactly the shared corner, with no rounding drift.
  const last = out.at(-1);
  if (last) last.to = { ...frame.to };
  return out;
}

/** Splits segments in half (de Casteljau, exact) until each spans at most `maxSpan` along the edge. */
function subdivide(segments: LocalSegment[], maxSpan: number): LocalSegment[] {
  const out: LocalSegment[] = [];
  let start: Point = { x: 0, y: 0 };
  const split = (p0: Point, s: LocalSegment, depth: number) => {
    const span = Math.max(p0.x, s.c1.x, s.c2.x, s.to.x) - Math.min(p0.x, s.c1.x, s.c2.x, s.to.x);
    if (span <= maxSpan || depth >= 4) {
      out.push(s);
      return;
    }
    const mid = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    const a = mid(p0, s.c1);
    const b = mid(s.c1, s.c2);
    const c = mid(s.c2, s.to);
    const ab = mid(a, b);
    const bc = mid(b, c);
    const m = mid(ab, bc);
    split(p0, { c1: a, c2: ab, to: m }, depth + 1);
    split(m, { c1: bc, c2: c, to: s.to }, depth + 1);
  };
  for (const s of segments) {
    split(start, s, 0);
    start = s.to;
  }
  return out;
}
