import type { Rng } from "../rng.ts";
import type { CubicSegment, KnobsPerEdge, Point } from "../types.ts";

export type EdgeShapeInput = {
  from: Point;
  to: Point;
  /** Unit vector the knob bulges along when `direction` is +1. */
  normal: Point;
  direction: 1 | -1;
  /** Knob scale: the shorter side of a cell, in board units. */
  size: number;
  knobsPerEdge: KnobsPerEdge;
  rng: Rng;
};

/** Draws one shared cut from `from` to `to` as cubic Béziers in board units. */
export type EdgeShape = (input: EdgeShapeInput) => CubicSegment[];

/**
 * Maps edge-local coordinates (`along` from `from` towards `to`, `across` in the
 * knob's direction) to board units.
 */
export function edgeFrame({ from, to, normal, direction }: EdgeShapeInput) {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const ux = (to.x - from.x) / length;
  const uy = (to.y - from.y) / length;
  const point = (along: number, across: number): Point => ({
    x: from.x + ux * along + normal.x * across * direction,
    y: from.y + uy * along + normal.y * across * direction,
  });
  return { length, point };
}
