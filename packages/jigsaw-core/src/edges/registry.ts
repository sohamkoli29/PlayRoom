import type { Rng } from "../rng.ts";
import type { KnobStyle, KnobsPerEdge } from "../types.ts";
import { KNOBS, MIXED_CHOICES, straightLine, weaveBump, type KnobShape } from "./knobs.ts";
import type { KnobSlot, LocalSegment } from "./types.ts";

/** Knob scale with two knobs per edge, as a share of the one-knob size. */
const TWO_KNOB_SCALE = 0.62;

export const SUPPORTED_KNOB_STYLES: readonly KnobStyle[] = ["classic", "peanut", "round", "square", "weave", "mixed"];

/** Where the knobs sit along an edge of `length`: the middle, or about 1/3 and 2/3. */
export function knobSlots(length: number, knobsPerEdge: KnobsPerEdge): KnobSlot[] {
  if (knobsPerEdge === 1) return [{ a: 0, b: length, centre: length / 2 }];
  return [
    { a: 0, b: length / 2, centre: length / 3 },
    { a: length / 2, b: length, centre: (2 * length) / 3 },
  ];
}

/**
 * One shared cut in its local frame, from (0, 0) to (length, 0). Every knob on
 * the edge uses the edge's one direction (applied later by the warp), so the two
 * neighbours always stay complementary. Returns the knob shape it used.
 */
export function drawEdgeLocal(
  style: KnobStyle,
  length: number,
  size: number,
  knobsPerEdge: KnobsPerEdge,
  rng: Rng,
  /** Largest knob unit that fits beside this edge (thin pieces in random cuts). */
  maxUnit = Infinity,
): { shape: KnobShape | "square" | "weave"; segments: LocalSegment[] } {
  if (!Object.hasOwn(KNOB_STYLE_SET, style)) throw new Error(`Unknown knob style "${style}"`);
  if (style === "square") return { shape: "square", segments: straightLine(0, length) };
  if (style === "weave") {
    // Knobless: each edge is one deep bump per slot (generate.ts picks the
    // bump directions in a checkerboard, so pieces read as woven peanuts).
    const unit = Math.min(size, length, maxUnit) * (knobsPerEdge === 2 ? TWO_KNOB_SCALE : 1);
    return { shape: "weave", segments: knobSlots(length, knobsPerEdge).flatMap((slot) => weaveBump(slot, unit, rng)) };
  }
  // Mixed: one seeded pick per edge (both knobs of a 2-knob edge match).
  const shape: KnobShape = style === "mixed" ? MIXED_CHOICES[rng.int(0, MIXED_CHOICES.length - 1)]! : style;
  // Knobs never outgrow a short (jittered) edge.
  const unit = Math.min(size, length, maxUnit) * (knobsPerEdge === 2 ? TWO_KNOB_SCALE : 1);
  const draw = KNOBS[shape];
  return { shape, segments: knobSlots(length, knobsPerEdge).flatMap((slot) => draw(slot, unit, rng)) };
}

const KNOB_STYLE_SET: Record<KnobStyle, true> = {
  classic: true,
  peanut: true,
  round: true,
  square: true,
  weave: true,
  mixed: true,
};
