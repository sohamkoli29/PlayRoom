import type { JigsawSettings } from "@playroom/shared";

export const KNOB_LABELS: Record<JigsawSettings["knobStyle"], string> = {
  classic: "Classic",
  peanut: "Peanut",
  round: "Round bubble",
  square: "Square (no knobs)",
  weave: "Peanut weave (no knobs)",
  mixed: "Mixed random",
};

export const CUT_LABELS: Record<JigsawSettings["cutStyle"], string> = {
  grid: "Straight grid",
  wavy: "Wavy grid",
  random: "Random cuts",
};

export function timeLimitLabel(minutes: JigsawSettings["timeLimit"]): string {
  return minutes === null ? "None" : `${minutes} min`;
}
