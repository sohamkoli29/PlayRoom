import { generatePuzzle } from "./generate.ts";
import { piecePath, toSvgPath } from "./path.ts";
import type { CutStyle, KnobStyle, KnobsPerEdge, Rect } from "./types.ts";

export type SvgShape = { d: string; viewBox: string };

const PREVIEW_SEED = "playroom-preview";

/**
 * One sample piece for the lobby's settings previews: the middle piece of a
 * small 3 × 3 puzzle cut with these settings, as an SVG path that fits its viewBox.
 */
export function samplePieceSvg(knobStyle: KnobStyle, cutStyle: CutStyle, knobsPerEdge: KnobsPerEdge): SvgShape {
  const puzzle = generatePuzzle({
    seed: PREVIEW_SEED,
    imageWidth: 300,
    imageHeight: 300,
    // A weave needs whole 2 × 2 blocks: 3 × 3 blocks gives inner pieces too.
    pieceCount: knobStyle === "weave" ? 18 : 9,
    knobStyle,
    cutStyle,
    knobsPerEdge,
  });
  // The piece with the most cut edges: the middle one of a 3 × 3 puzzle.
  const cuts = (p: (typeof puzzle.pieces)[number]) =>
    Object.values(p.edges)
      .flat()
      .filter((e) => e.kind === "cut").length;
  const piece = puzzle.pieces.reduce((best, p) => (cuts(p) > cuts(best) ? p : best));
  const pad = 4;
  const b: Rect = piece.bounds;
  return {
    d: toSvgPath(piecePath(piece), 1),
    viewBox: `${round(b.x - pad)} ${round(b.y - pad)} ${round(b.width + pad * 2)} ${round(b.height + pad * 2)}`,
  };
}

/**
 * Every piece outline of a puzzle with these settings, as one SVG path over the
 * image (viewBox = image size). Drawn over the chosen image as a cut preview.
 */
export function puzzleOutlineSvg(options: {
  imageWidth: number;
  imageHeight: number;
  pieceCount: number;
  knobStyle: KnobStyle;
  cutStyle: CutStyle;
  knobsPerEdge: KnobsPerEdge;
}): SvgShape & { cols: number; rows: number; pieces: number } {
  const puzzle = generatePuzzle({ seed: PREVIEW_SEED, ...options });
  const d = puzzle.pieces
    .map((piece) => {
      // piecePath is relative to the cell; shift each outline to its place.
      const commands = piecePath(piece).map((c) => {
        if (c.type === "closePath") return c;
        if (c.type === "bezierCurveTo")
          return {
            ...c,
            cp1x: c.cp1x + piece.x,
            cp1y: c.cp1y + piece.y,
            cp2x: c.cp2x + piece.x,
            cp2y: c.cp2y + piece.y,
            x: c.x + piece.x,
            y: c.y + piece.y,
          };
        return { ...c, x: c.x + piece.x, y: c.y + piece.y };
      });
      return toSvgPath(commands, 1);
    })
    .join(" ");
  return { d, viewBox: `0 0 ${puzzle.width} ${puzzle.height}`, cols: puzzle.cols, rows: puzzle.rows, pieces: puzzle.pieces.length };
}

const round = (n: number) => Math.round(n * 10) / 10;
