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
