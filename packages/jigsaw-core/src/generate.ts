import { getEdgeShape } from "./edges/registry.ts";
import { NotYetSupportedError } from "./errors.ts";
import { gridFor } from "./grid.ts";
import { createRng, normalizeSeed } from "./rng.ts";
import { scatterPieces } from "./scatter.ts";
import type {
  CubicSegment,
  Piece,
  PieceEdge,
  PieceType,
  Point,
  Puzzle,
  PuzzleOptions,
  Rect,
  SharedEdge,
  Side,
} from "./types.ts";
import { SIDES } from "./types.ts";

/**
 * Builds the whole puzzle from its settings. The same options always give the
 * same pieces, so only the seed and settings ever cross the network.
 */
export function generatePuzzle(options: PuzzleOptions): Puzzle {
  const { imageWidth, imageHeight, pieceCount } = options;
  const knobStyle = options.knobStyle ?? "classic";
  const knobsPerEdge = options.knobsPerEdge ?? 1;
  const cutStyle = options.cutStyle ?? "grid";
  if (cutStyle !== "grid") throw new NotYetSupportedError(`The "${cutStyle}" cut style`);
  const shape = getEdgeShape(knobStyle);

  const seed = normalizeSeed(options.seed);
  const rng = createRng(seed);
  const { cols, rows, cellW, cellH } = gridFor(pieceCount, imageWidth, imageHeight);
  const size = Math.min(cellW, cellH);

  // Straight grid: corners sit exactly on the cell lines. Random cuts (M10)
  // will jitter these, and both neighbours still share them.
  const corner = (row: number, col: number): Point => ({ x: col * cellW, y: row * cellH });

  // horizontal[r][c]: the cut above row r (r ≥ 1); vertical[r][c]: left of column c (c ≥ 1).
  const horizontal: SharedEdge[][] = [];
  const vertical: SharedEdge[][] = [];
  const edges: SharedEdge[] = [];
  const makeEdge = (id: string, orientation: SharedEdge["orientation"], from: Point, to: Point) => {
    const direction = rng.sign();
    const normal = orientation === "horizontal" ? { x: 0, y: 1 } : { x: 1, y: 0 };
    const segments = shape({ from, to, normal, direction, size, knobsPerEdge, rng });
    const edge: SharedEdge = { id, orientation, from, to, direction, segments };
    edges.push(edge);
    return edge;
  };
  for (let r = 1; r < rows; r++) {
    horizontal[r] = [];
    for (let c = 0; c < cols; c++) {
      horizontal[r]![c] = makeEdge(`h${r}-${c}`, "horizontal", corner(r, c), corner(r, c + 1));
    }
  }
  for (let r = 0; r < rows; r++) {
    vertical[r] = [];
    for (let c = 1; c < cols; c++) {
      vertical[r]![c] = makeEdge(`v${r}-${c}`, "vertical", corner(r, c), corner(r + 1, c));
    }
  }

  const pieces: Piece[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const id = r * cols + c;
      const tl = corner(r, c);
      const tr = corner(r, c + 1);
      const br = corner(r + 1, c + 1);
      const bl = corner(r + 1, c);
      // The piece walks its outline clockwise: top, right, bottom, left.
      const sides: Record<Side, PieceEdge> = {
        top:
          r === 0
            ? { kind: "flat", from: tl, to: tr }
            : cut(horizontal[r]![c]!, false, id - cols, -1),
        right:
          c === cols - 1
            ? { kind: "flat", from: tr, to: br }
            : cut(vertical[r]![c + 1]!, false, id + 1, 1),
        bottom:
          r === rows - 1
            ? { kind: "flat", from: br, to: bl }
            : cut(horizontal[r + 1]![c]!, true, id + cols, 1),
        left:
          c === 0 ? { kind: "flat", from: bl, to: tl } : cut(vertical[r]![c]!, true, id - 1, -1),
      };
      pieces.push({
        id,
        row: r,
        col: c,
        type: pieceType(sides),
        x: tl.x,
        y: tl.y,
        width: br.x - tl.x,
        height: br.y - tl.y,
        edges: sides,
        bounds: localBounds(sides, tl),
        start: { x: 0, y: 0 },
      });
    }
  }

  const width = cols * cellW;
  const height = rows * cellH;
  const bounds = scatterPieces(pieces, { width, height, size }, rng);

  return { seed, cols, rows, cellW, cellH, width, height, knobStyle, knobsPerEdge, cutStyle, pieces, edges, bounds };
}

/**
 * `side` is +1 for the piece above / left of the cut (its bottom or right side)
 * and −1 for the piece below / right, so the two always get opposite tabs.
 */
function cut(edge: SharedEdge, reversed: boolean, neighbourId: number, side: 1 | -1): PieceEdge {
  const tab = (edge.direction * side) as 1 | -1;
  return { kind: "cut", edge, tab, reversed, neighbourId };
}

function pieceType(sides: Record<Side, PieceEdge>): PieceType {
  const flats = SIDES.filter((side) => sides[side].kind === "flat").length;
  return flats >= 2 ? "corner" : flats === 1 ? "edge" : "inner";
}

/** Bézier curves stay inside their control points, so this box always holds the outline. */
function localBounds(sides: Record<Side, PieceEdge>, origin: Point): Rect {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const add = (p: Point) => {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  };
  for (const side of SIDES) {
    const edge = sides[side];
    if (edge.kind === "flat") {
      add(edge.from);
      add(edge.to);
    } else {
      add(edge.edge.from);
      edge.edge.segments.forEach((s: CubicSegment) => [s.c1, s.c2, s.to].forEach(add));
    }
  }
  return { x: minX - origin.x, y: minY - origin.y, width: maxX - minX, height: maxY - minY };
}
