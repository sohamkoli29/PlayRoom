import { NotYetSupportedError } from "../errors.ts";
import type { KnobStyle } from "../types.ts";
import { classicEdge } from "./classic.ts";
import type { EdgeShape } from "./types.ts";

const comingLater =
  (label: string): EdgeShape =>
  () => {
    throw new NotYetSupportedError(`The "${label}" knob shape`);
  };

/** knobStyle → edge drawer. Milestone 10 replaces the stubs. */
export const EDGE_SHAPES: Record<KnobStyle, EdgeShape> = {
  classic: classicEdge,
  peanut: comingLater("peanut"),
  round: comingLater("round"),
  square: comingLater("square"),
  mixed: comingLater("mixed"),
};

export const SUPPORTED_KNOB_STYLES: readonly KnobStyle[] = ["classic"];

export function getEdgeShape(style: KnobStyle): EdgeShape {
  const shape = Object.hasOwn(EDGE_SHAPES, style) ? EDGE_SHAPES[style] : undefined;
  if (!shape) throw new Error(`Unknown knob style "${style}"`);
  return shape;
}
