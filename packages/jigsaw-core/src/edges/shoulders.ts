import type { Point } from "../types.ts";
import type { KnobSlot } from "./types.ts";

export const p = (x: number, y: number): Point => ({ x, y });

/** Shoulder controls: a straight run along the edge into and out of the knob. */
export const shoulderIn = (slot: KnobSlot, mid: number) => p(slot.a + 0.4 * (mid - slot.a), 0);
export const shoulderOut = (slot: KnobSlot, mid: number) => p(slot.b - 0.4 * (slot.b - mid), 0);
