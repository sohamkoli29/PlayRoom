import type { Rng } from "./rng.ts";
import type { CutStyle, Point } from "./types.ts";
import { FLAT, type Wave } from "./edges/warp.ts";

/** Random cuts move each grid corner by up to this share of a cell. */
export const CORNER_JITTER = 0.2;
/** Wave heights, as a share of the cell's shorter side (random cuts are already uneven, so they wave less). */
const WAVES = { grid: [0, 0], wavy: [0.07, 0.035], random: [0.05, 0.025] } as const;
/** The deepest a knob reaches, as a share of its unit (peanut's top, with margin). */
export const KNOB_DEPTH = 0.34;

/**
 * The grid corners for a cut style. Straight and wavy grids keep them on the
 * cell lines; random cuts jitter them (border corners only slide along the
 * border, and the four outer corners stay put). Neighbours share each corner.
 */
export function gridCorners(
  cutStyle: CutStyle,
  cols: number,
  rows: number,
  cellW: number,
  cellH: number,
  rng: Rng,
): Point[][] {
  const corners: Point[][] = [];
  for (let r = 0; r <= rows; r++) {
    corners[r] = [];
    for (let c = 0; c <= cols; c++) {
      let x = c * cellW;
      let y = r * cellH;
      if (cutStyle === "random") {
        const innerCol = c > 0 && c < cols;
        const innerRow = r > 0 && r < rows;
        // Fixed draw order: two draws per corner, used or not.
        const jx = rng.range(-CORNER_JITTER, CORNER_JITTER) * cellW;
        const jy = rng.range(-CORNER_JITTER, CORNER_JITTER) * cellH;
        if (innerCol) x += jx;
        if (innerRow) y += jy;
      }
      corners[r]![c] = { x, y };
    }
  }
  return corners;
}

/** A seeded gentle wave for one cut line (flat on a straight grid). */
export function cutWave(cutStyle: CutStyle, size: number, rng: Rng): Wave {
  if (cutStyle === "grid") return FLAT;
  const [main, second] = WAVES[cutStyle];
  return { a1: rng.range(-main, main) * size, a2: rng.range(-second, second) * size };
}

/** The most a wave can move a line, in board units. */
export const maxWave = (cutStyle: CutStyle, size: number) => (WAVES[cutStyle][0] + WAVES[cutStyle][1]) * size;

/**
 * The largest knob unit that still fits beside an edge: with random cuts a piece
 * can be thin, and a knob from each side (plus both waves) must fit across it.
 * `room` is the shorter distance from this cut to the next cut on either side.
 */
export function knobUnitLimit(room: number, cutStyle: CutStyle, size: number): number {
  return Math.max(0, room - 2 * maxWave(cutStyle, size)) / (2 * KNOB_DEPTH + 0.06);
}

/**
 * Knob scale for a cut whose corners make sharp angles: a knob near a narrow
 * corner would run into the knob of the other edge there. Full size from 90°,
 * shrinking to 40% at 40° or less. Only random cuts make such angles.
 */
export function cornerAngleScale(minAngleRad: number): number {
  const deg = (minAngleRad * 180) / Math.PI;
  return Math.min(1, Math.max(0.4, 0.4 + ((deg - 40) / 50) * 0.6));
}

/** The angle at `at` between the lines to `a` and to `b`, in radians. */
export function angleAt(at: Point, a: Point, b: Point): number {
  const ux = a.x - at.x;
  const uy = a.y - at.y;
  const vx = b.x - at.x;
  const vy = b.y - at.y;
  const cos = (ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy));
  return Math.acos(Math.min(1, Math.max(-1, cos)));
}
