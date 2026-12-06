import type { JigsawSettings } from "@playroom/shared";

export type KnobStyle = JigsawSettings["knobStyle"];
export type CutStyle = JigsawSettings["cutStyle"];
export type KnobsPerEdge = JigsawSettings["knobsPerEdge"];

export type Point = { x: number; y: number };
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
  /** Correct position: the top-left of its cell, in board units. */
  x: number;
  y: number;
  width: number;
  height: number;
  edges: Record<Side, PieceEdge>;
  /** Bounding box including knob overhang, relative to (x, y). */
  bounds: Rect;
  /** Seeded start position, outside the board frame. */
  start: Point;
};

export type PuzzleOptions = {
  seed: number | string;
  imageWidth: number;
  imageHeight: number;
  pieceCount: number;
  knobStyle?: KnobStyle;
  knobsPerEdge?: KnobsPerEdge;
  cutStyle?: CutStyle;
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
