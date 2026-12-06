import { angleAt, cornerAngleScale, cutWave, gridCorners, knobUnitLimit } from "./cuts.ts";
import { drawEdgeLocal } from "./edges/registry.ts";
import { warpSegments } from "./edges/warp.ts";
import { gridFor, weaveAcross, weaveGridFor } from "./grid.ts";
import { createRng, normalizeSeed } from "./rng.ts";
import { toRotation } from "./rotation.ts";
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
 *
 * Random draws happen in a fixed order: corners (random cuts only), then each
 * edge (wave, then knobs), then the scatter, then start rotations (rotation only).
 */
export function generatePuzzle(options: PuzzleOptions): Puzzle {
  const { imageWidth, imageHeight, pieceCount } = options;
  const knobStyle = options.knobStyle ?? "classic";
  const knobsPerEdge = options.knobsPerEdge ?? 1;
  const cutStyle = options.cutStyle ?? "grid";
  const rotation = options.rotation ?? false;
  if (knobsPerEdge !== 1 && knobsPerEdge !== 2) throw new Error(`Unsupported knobs per edge: ${String(knobsPerEdge)}`);
  if (!["grid", "wavy", "random"].includes(cutStyle)) throw new Error(`Unknown cut style "${cutStyle}"`);

  const seed = normalizeSeed(options.seed);
  const rng = createRng(seed);
  const weave = knobStyle === "weave";
  const { cols, rows, cellW, cellH } = (weave ? weaveGridFor : gridFor)(pieceCount, imageWidth, imageHeight);
  const size = Math.min(cellW, cellH);
  const corners = gridCorners(cutStyle, cols, rows, cellW, cellH, rng);
  const corner = (row: number, col: number): Point => corners[row]![col]!;

  // horizontal[r][c]: the cut above row r (r ≥ 1); vertical[r][c]: left of column c (c ≥ 1).
  const horizontal: SharedEdge[][] = [];
  const vertical: SharedEdge[][] = [];
  const edges: SharedEdge[] = [];
  const mid = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
  /** Distance from a cut's midpoint to the nearest parallel cut (or border) on either side. */
  const roomBeside = (orientation: SharedEdge["orientation"], r: number, c: number) => {
    if (orientation === "horizontal") {
      const here = mid(corner(r, c), corner(r, c + 1));
      return Math.min(
        gap(here, mid(corner(r - 1, c), corner(r - 1, c + 1))),
        gap(here, mid(corner(r + 1, c), corner(r + 1, c + 1))),
      );
    }
    const here = mid(corner(r, c), corner(r + 1, c));
    return Math.min(
      gap(here, mid(corner(r, c - 1), corner(r + 1, c - 1))),
      gap(here, mid(corner(r, c + 1), corner(r + 1, c + 1))),
    );
  };
  /** The sharpest angle this cut makes with the cuts that meet it at either end. */
  const sharpestAngle = (orientation: SharedEdge["orientation"], r: number, c: number) => {
    const [a, b] = orientation === "horizontal" ? [corner(r, c), corner(r, c + 1)] : [corner(r, c), corner(r + 1, c)];
    const across =
      orientation === "horizontal"
        ? [
            [corner(r - 1, c), corner(r + 1, c)],
            [corner(r - 1, c + 1), corner(r + 1, c + 1)],
          ]
        : [
            [corner(r, c - 1), corner(r, c + 1)],
            [corner(r + 1, c - 1), corner(r + 1, c + 1)],
          ];
    return Math.min(...across[0]!.map((q) => angleAt(a, b, q)), ...across[1]!.map((q) => angleAt(b, a, q)));
  };
  const makeEdge = (
    id: string,
    orientation: SharedEdge["orientation"],
    r: number,
    c: number,
    from: Point,
    to: Point,
  ) => {
    const drawn = rng.sign();
    // Weave: checkerboard bumps. A +1 bulges down / right. The piece above or
    // left of the cut decides: an even cell (r + c) pinches top/bottom and
    // swells left/right; an odd cell the other way round.
    const before = orientation === "horizontal" ? r - 1 + c : r + c - 1;
    const direction: 1 | -1 =
      knobStyle === "weave" ? ((before % 2 === 0) === (orientation === "horizontal") ? -1 : 1) : drawn;
    const wave = cutWave(cutStyle, size, rng);
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    // Across the line, on the side a +1 knob bulges: down for horizontal cuts, right for vertical.
    const ux = (to.x - from.x) / length;
    const uy = (to.y - from.y) / length;
    const normal = orientation === "horizontal" ? { x: -uy, y: ux } : { x: uy, y: -ux };
    const maxUnit =
      cutStyle === "random"
        ? Math.min(
            knobUnitLimit(roomBeside(orientation, r, c), cutStyle, size),
            size * cornerAngleScale(sharpestAngle(orientation, r, c)),
          )
        : knobUnitLimit(roomBeside(orientation, r, c), cutStyle, size);
    const { shape, segments: local } = drawEdgeLocal(knobStyle, length, size, knobsPerEdge, rng, maxUnit);
    const segments = warpSegments(local, { from, to, normal, direction, wave });
    const edge: SharedEdge = { id, orientation, from, to, direction, shape, segments };
    edges.push(edge);
    return edge;
  };
  // Basket weave: a cut inside a two-cell piece is never made.
  const insideH = (r: number, c: number) => weave && r % 2 === 1 && !weaveAcross(r, c);
  const insideV = (r: number, c: number) => weave && c % 2 === 1 && weaveAcross(r, c);
  for (let r = 1; r < rows; r++) {
    horizontal[r] = [];
    for (let c = 0; c < cols; c++) {
      if (insideH(r, c)) continue;
      horizontal[r]![c] = makeEdge(`h${r}-${c}`, "horizontal", r, c, corner(r, c), corner(r, c + 1));
    }
  }
  for (let r = 0; r < rows; r++) {
    vertical[r] = [];
    for (let c = 1; c < cols; c++) {
      if (insideV(r, c)) continue;
      vertical[r]![c] = makeEdge(`v${r}-${c}`, "vertical", r, c, corner(r, c), corner(r + 1, c));
    }
  }

  // Which piece each cell belongs to: one cell each, or (weave) the pair's first cell.
  const pieceOfCell: number[] = [];
  const firstCells: { r: number; c: number; across: boolean | null }[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!weave) {
        pieceOfCell[r * cols + c] = firstCells.length;
        firstCells.push({ r, c, across: null });
        continue;
      }
      const across = weaveAcross(r, c);
      if (across ? c % 2 === 1 : r % 2 === 1) {
        pieceOfCell[r * cols + c] = pieceOfCell[across ? r * cols + c - 1 : (r - 1) * cols + c]!;
        continue;
      }
      pieceOfCell[r * cols + c] = firstCells.length;
      firstCells.push({ r, c, across });
    }
  }
  const pieceAt = (r: number, c: number) => pieceOfCell[r * cols + c]!;
  /** One cell's side, as seen from that cell (a border, or a cut to the neighbouring piece). */
  const cellSide = (r: number, c: number, side: Side): PieceEdge => {
    const tl = corner(r, c);
    const tr = corner(r, c + 1);
    const br = corner(r + 1, c + 1);
    const bl = corner(r + 1, c);
    if (side === "top")
      return r === 0 ? { kind: "flat", from: tl, to: tr } : cut(horizontal[r]![c]!, false, pieceAt(r - 1, c), -1);
    if (side === "right")
      return c === cols - 1
        ? { kind: "flat", from: tr, to: br }
        : cut(vertical[r]![c + 1]!, false, pieceAt(r, c + 1), 1);
    if (side === "bottom")
      return r === rows - 1
        ? { kind: "flat", from: br, to: bl }
        : cut(horizontal[r + 1]![c]!, true, pieceAt(r + 1, c), 1);
    return c === 0 ? { kind: "flat", from: bl, to: tl } : cut(vertical[r]![c]!, true, pieceAt(r, c - 1), -1);
  };

  const pieces: Piece[] = firstCells.map(({ r, c, across }, id) => {
    // The piece walks its outline clockwise: top, right, bottom, left.
    let sides: Record<Side, PieceEdge[]>;
    if (across === true) {
      sides = {
        top: [cellSide(r, c, "top"), cellSide(r, c + 1, "top")],
        right: [cellSide(r, c + 1, "right")],
        bottom: [cellSide(r, c + 1, "bottom"), cellSide(r, c, "bottom")],
        left: [cellSide(r, c, "left")],
      };
    } else if (across === false) {
      sides = {
        top: [cellSide(r, c, "top")],
        right: [cellSide(r, c, "right"), cellSide(r + 1, c, "right")],
        bottom: [cellSide(r + 1, c, "bottom")],
        left: [cellSide(r + 1, c, "left"), cellSide(r, c, "left")],
      };
    } else {
      sides = {
        top: [cellSide(r, c, "top")],
        right: [cellSide(r, c, "right")],
        bottom: [cellSide(r, c, "bottom")],
        left: [cellSide(r, c, "left")],
      };
    }
    // The origin is the straight-grid cell (or pair of cells), even when the corners are jittered.
    const origin = { x: c * cellW, y: r * cellH };
    return {
      id,
      row: r,
      col: c,
      type: pieceType(sides),
      x: origin.x,
      y: origin.y,
      width: across === true ? cellW * 2 : cellW,
      height: across === false ? cellH * 2 : cellH,
      edges: sides,
      bounds: localBounds(sides, origin),
      start: { x: 0, y: 0 },
      startRotation: 0,
    };
  });

  const width = cols * cellW;
  const height = rows * cellH;
  const bounds = scatterPieces(pieces, { width, height, size, rotation }, rng);
  if (rotation) for (const piece of pieces) piece.startRotation = toRotation(rng.int(0, 3));

  return {
    seed,
    cols,
    rows,
    cellW,
    cellH,
    width,
    height,
    knobStyle,
    knobsPerEdge,
    cutStyle,
    rotation,
    pieces,
    edges,
    bounds,
  };
}

/**
 * `side` is +1 for the piece above / left of the cut (its bottom or right side)
 * and −1 for the piece below / right, so the two always get opposite tabs.
 */
function cut(edge: SharedEdge, reversed: boolean, neighbourId: number, side: 1 | -1): PieceEdge {
  const tab = (edge.direction * side) as 1 | -1;
  return { kind: "cut", edge, tab, reversed, neighbourId };
}

function pieceType(sides: Record<Side, PieceEdge[]>): PieceType {
  const flats = SIDES.filter((side) => sides[side].every((e) => e.kind === "flat")).length;
  return flats >= 2 ? "corner" : flats === 1 ? "edge" : "inner";
}

/** Bézier curves stay inside their control points, so this box always holds the outline. */
function localBounds(sides: Record<Side, PieceEdge[]>, origin: Point): Rect {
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
  for (const edge of SIDES.flatMap((side) => sides[side])) {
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
