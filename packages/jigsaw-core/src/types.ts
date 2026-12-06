import type { JigsawSettings } from "@playroom/shared";

export type KnobStyle = JigsawSettings["knobStyle"];
export type CutStyle = JigsawSettings["cutStyle"];
export type KnobsPerEdge = JigsawSettings["knobsPerEdge"];

export type Point = { x: number; y: number };
/** Quarter turns clockwise (on screen, where y points down): 0, 90°, 180°, 270°. */
export type Rotation = 0 | 1 | 2 | 3;
export type Rect = { x: number; y: number; width: number; height: number };

/** One cubic Bézier segment; its start is the previous segment's end. */
export type CubicSegment = { c1: Point; c2: Point; to: Point };

/**
 * One cut line shared by two neighbouring pieces, in board units (image pixels).
 * Horizontal edges run left → right, vertical ones top → bottom.
 */
export type SharedEdge = {
  id: string;
  orientation: "horizontal" | "vertical";
  from: Point;
  to: Point;
  /**
   * +1: the knob bulges down (horizontal) or right (vertical), so it is a tab on
   * the piece above / left and a blank on the piece below / right. −1: the reverse.
   */
  direction: 1 | -1;
  /** The knob shape drawn on this edge (for "mixed", the seeded pick). */
  shape: "classic" | "peanut" | "round" | "square" | "weave";
  segments: CubicSegment[];
};

export type Side = "top" | "right" | "bottom" | "left";
export const SIDES: readonly Side[] = ["top", "right", "bottom", "left"];

/** A piece's view of one side: a border (flat) or a shared cut. */
export type PieceEdge =
  | { kind: "flat"; from: Point; to: Point }
  | {
      kind: "cut";
      edge: SharedEdge;
      /** +1 tab (sticks out of this piece), −1 blank (cut into it). */
      tab: 1 | -1;
      /** True when this piece walks the shared edge backwards (bottom and left sides). */
      reversed: boolean;
      neighbourId: number;
    };

export type PieceType = "corner" | "edge" | "inner";

export type Piece = {
  id: number;
  row: number;
  col: number;
  type: PieceType;
  /**
   * Correct position: the top-left of its grid cell, in board units. With random
   * cuts the outline's corners are jittered, but this origin (and the cell size)
   * stays on the straight grid, so positions and snapping work the same way.
   */
  x: number;
  y: number;
  width: number;
  height: number;
  /**
   * Each side's edges in clockwise order. One per side for a one-cell piece;
   * a two-cell weave piece has two along each long side.
   */
  edges: Record<Side, PieceEdge[]>;
  /** Bounding box including knob overhang, relative to (x, y). */
  bounds: Rect;
  /** Seeded start position, outside the board frame. */
  start: Point;
  /** Seeded start rotation (always 0 unless the puzzle has rotation on). Turns happen around the cell's centre. */
  startRotation: Rotation;
};

export type PuzzleOptions = {
  seed: number | string;
  imageWidth: number;
  imageHeight: number;
  pieceCount: number;
  knobStyle?: KnobStyle;
  knobsPerEdge?: KnobsPerEdge;
  cutStyle?: CutStyle;
  /** Pieces start at a seeded 0/90/180/270° and must be turned back to 0 to place. */
  rotation?: boolean;
};

export type Puzzle = {
  seed: number;
  cols: number;
  rows: number;
  cellW: number;
  cellH: number;
  /** The target area is (0, 0, width, height): the image size. */
  width: number;
  height: number;
  knobStyle: KnobStyle;
  knobsPerEdge: KnobsPerEdge;
  cutStyle: CutStyle;
  rotation: boolean;
  pieces: Piece[];
  edges: SharedEdge[];
  /** Everything: the target area plus every scattered piece. Use it to fit the view. */
  bounds: Rect;
};

export type PathCommand =
  | { type: "moveTo"; x: number; y: number }
  | { type: "lineTo"; x: number; y: number }
  | { type: "bezierCurveTo"; cp1x: number; cp1y: number; cp2x: number; cp2y: number; x: number; y: number }
  | { type: "closePath" };
