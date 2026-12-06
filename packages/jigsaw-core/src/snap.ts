import { rotatedOffset } from "./rotation.ts";
import type { Piece, Point, Puzzle, Rotation } from "./types.ts";
import { SIDES } from "./types.ts";

/** The doc's snap distance, in board units (image pixels). */
export const DEFAULT_SNAP_TOLERANCE = 15;

/** Current top-left of each piece's cell, indexed by piece id. */
export type Positions = Readonly<Record<number, Point>>;

/** True when a piece dropped with its cell's top-left at (x, y) is close enough to snap in. */
export function isNearCorrect(
  piece: Pick<Piece, "x" | "y">,
  x: number,
  y: number,
  tolerance = DEFAULT_SNAP_TOLERANCE,
): boolean {
  return Math.hypot(x - piece.x, y - piece.y) <= tolerance;
}

export type Join = {
  /** The group member that touches the neighbour. */
  pieceId: number;
  neighbourId: number;
  /** Move the whole group by this much and it lines up exactly with the neighbour. */
  dx: number;
  dy: number;
  distance: number;
};

/**
 * True neighbours of any piece in `group` (not in it already) that sit at the
 * right offset from it, within `tolerance`. Closest first.
 *
 * With `rotations`, both pieces must be turned the same way, and the offset is
 * checked in that turned frame (turns are around each cell's centre, and every
 * cell is the same size, so the true offset simply turns with them).
 */
export function findJoinableNeighbours(
  puzzle: Pick<Puzzle, "pieces">,
  group: readonly number[],
  positions: Positions,
  tolerance = DEFAULT_SNAP_TOLERANCE,
  rotations?: Readonly<Record<number, Rotation>>,
): Join[] {
  const members = new Set(group);
  const joins: Join[] = [];
  for (const pieceId of group) {
    const piece = puzzle.pieces[pieceId];
    const at = positions[pieceId];
    if (!piece || !at) continue;
    for (const edge of SIDES.flatMap((side) => piece.edges[side])) {
      if (edge.kind !== "cut" || members.has(edge.neighbourId)) continue;
      const neighbour = puzzle.pieces[edge.neighbourId];
      const theirs = positions[edge.neighbourId];
      if (!neighbour || !theirs) continue;
      const r = rotations?.[pieceId] ?? 0;
      if ((rotations?.[edge.neighbourId] ?? 0) !== r) continue;
      // Where this piece should be, judging by the neighbour's position.
      const offset = rotatedOffset(piece, neighbour, r);
      const dx = theirs.x - offset.x - at.x;
      const dy = theirs.y - offset.y - at.y;
      const distance = Math.hypot(dx, dy);
      if (distance <= tolerance) joins.push({ pieceId, neighbourId: edge.neighbourId, dx, dy, distance });
    }
  }
  return joins.sort((a, b) => a.distance - b.distance);
}

/**
 * Snap distance for a puzzle: the doc's 15 board units, widened to 10% of a
 * cell on big pieces so a drop that looks right on screen still snaps.
 */
export function snapToleranceFor(puzzle: Pick<Puzzle, "cellW" | "cellH">): number {
  return Math.max(DEFAULT_SNAP_TOLERANCE, 0.1 * Math.min(puzzle.cellW, puzzle.cellH));
}
