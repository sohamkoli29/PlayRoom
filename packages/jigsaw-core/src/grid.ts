export type Grid = { cols: number; rows: number; cellW: number; cellH: number };

export const MIN_PIECES = 4;
export const MAX_PIECES = 1000;

/**
 * Picks cols × rows as close to `pieceCount` as the image allows while keeping
 * cells close to square (knobs look wrong on long, thin pieces).
 */
export function gridFor(pieceCount: number, imageWidth: number, imageHeight: number): Grid {
  if (!(imageWidth > 0 && imageHeight > 0)) throw new Error("Image size must be positive");
  const target = Math.min(MAX_PIECES, Math.max(MIN_PIECES, Math.round(pieceCount)));

  let best: (Grid & { score: number }) | null = null;
  for (let rows = 2; rows <= target; rows++) {
    // The two column counts around the ideal one for this many rows.
    const ideal = target / rows;
    for (const cols of [Math.floor(ideal), Math.ceil(ideal)]) {
      if (cols < 2) continue;
      const cellW = imageWidth / cols;
      const cellH = imageHeight / rows;
      const countError = Math.abs(cols * rows - target) / target;
      const shapeError = Math.abs(Math.log(cellW / cellH));
      // Shape matters more than hitting the count exactly, but a cell up to
      // ~1.25:1 is fine, so small shape errors cost little.
      const score = countError + Math.max(0, shapeError - 0.05) * 1.5;
      if (!best || score < best.score) best = { cols, rows, cellW, cellH, score };
    }
    if (rows > target / 2) break;
  }
  if (!best) throw new Error(`No grid for ${pieceCount} pieces`);
  const { cols, rows, cellW, cellH } = best;
  return { cols, rows, cellW, cellH };
}

/**
 * Basket weave: pieces are two cells long, laid in 2 × 2 blocks that alternate
 * a pair across with a pair down. So the cell grid is even both ways, and
 * `pieceCount` pieces need about pieceCount / 2 blocks.
 */
export function weaveGridFor(pieceCount: number, imageWidth: number, imageHeight: number): Grid {
  // A 2 × 2 block has the same shape as a cell, so pick the blocks like cells, then halve them.
  const blocks = gridFor(Math.max(MIN_PIECES, Math.round(pieceCount / 2)), imageWidth, imageHeight);
  return { cols: blocks.cols * 2, rows: blocks.rows * 2, cellW: blocks.cellW / 2, cellH: blocks.cellH / 2 };
}

/** In a basket weave, true when the 2 × 2 block holding cell (r, c) holds a pair laid across. */
export function weaveAcross(r: number, c: number): boolean {
  return (Math.floor(r / 2) + Math.floor(c / 2)) % 2 === 0;
}
