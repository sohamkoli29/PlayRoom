import type { Rng } from "./rng.ts";
import type { Piece, Rect } from "./types.ts";

type Board = { width: number; height: number; size: number };

/** Space kept clear between the target area and any scattered piece's outline. */
export const SCATTER_GAP = 0.15; // share of the cell size

/**
 * Sets every piece's seeded `start` in a ring of slots around the board frame,
 * never touching the target area. Returns the bounds of board + pieces.
 */
export function scatterPieces(pieces: Piece[], board: Board, rng: Rng): Rect {
  if (pieces.length === 0) return { x: 0, y: 0, width: board.width, height: board.height };
  const first = pieces[0]!;
  const cellW = first.width;
  const cellH = first.height;
  const gap = SCATTER_GAP * board.size;

  // The largest outline of any piece, relative to its cell's top-left.
  const reach = {
    left: Math.max(...pieces.map((p) => -p.bounds.x)),
    top: Math.max(...pieces.map((p) => -p.bounds.y)),
    right: Math.max(...pieces.map((p) => p.bounds.x + p.bounds.width - p.width)),
    bottom: Math.max(...pieces.map((p) => p.bounds.y + p.bounds.height - p.height)),
  };
  // Slots a bit bigger than a cell, so knobs of neighbouring pieces rarely overlap.
  const slotW = cellW + board.size * 0.45;
  const slotH = cellH + board.size * 0.45;
  const jitterX = (slotW - cellW) * 0.2;
  const jitterY = (slotH - cellH) * 0.2;

  // A piece's cell top-left `(x, y)` is allowed if its widest outline, plus
  // jitter, stays clear of the target area expanded by `gap`.
  const clear = (x: number, y: number) =>
    x + cellW + reach.right + jitterX <= -gap ||
    x - reach.left - jitterX >= board.width + gap ||
    y + cellH + reach.bottom + jitterY <= -gap ||
    y - reach.top - jitterY >= board.height + gap;

  let slots: { x: number; y: number }[] = [];
  for (let layers = 1; slots.length < pieces.length; layers++) {
    slots = [];
    // Slot centres on a lattice centred on the board, `layers` slots beyond its edges.
    const halfCols = Math.ceil(board.width / 2 / slotW) + layers + 1;
    const halfRows = Math.ceil(board.height / 2 / slotH) + layers + 1;
    const maxX = board.width / 2 + layers * slotW + slotW;
    const maxY = board.height / 2 + layers * slotH + slotH;
    for (let j = -halfRows; j <= halfRows; j++) {
      for (let i = -halfCols; i <= halfCols; i++) {
        const cx = board.width / 2 + i * slotW;
        const cy = board.height / 2 + j * slotH;
        if (Math.abs(cx - board.width / 2) > maxX || Math.abs(cy - board.height / 2) > maxY) continue;
        const x = cx - cellW / 2;
        const y = cy - cellH / 2;
        if (clear(x, y)) slots.push({ x, y });
      }
    }
  }

  // Seeded Fisher–Yates shuffle, then one slot per piece.
  for (let i = slots.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [slots[i], slots[j]] = [slots[j]!, slots[i]!];
  }
  // Keep the closest slots so the pile stays compact around the board.
  const centre = { x: board.width / 2, y: board.height / 2 };
  const distance = (s: { x: number; y: number }) =>
    Math.max(
      Math.abs(s.x + cellW / 2 - centre.x) - board.width / 2,
      Math.abs(s.y + cellH / 2 - centre.y) - board.height / 2,
    );
  const chosen = slots
    .map((slot, order) => ({ slot, order, d: distance(slot) }))
    .sort((a, b) => a.d - b.d || a.order - b.order)
    .slice(0, pieces.length)
    .sort((a, b) => a.order - b.order);

  let minX = 0;
  let minY = 0;
  let maxX = board.width;
  let maxY = board.height;
  pieces.forEach((piece, index) => {
    const { slot } = chosen[index]!;
    const x = slot.x + rng.range(-jitterX, jitterX);
    const y = slot.y + rng.range(-jitterY, jitterY);
    piece.start = { x, y };
    minX = Math.min(minX, x + piece.bounds.x);
    minY = Math.min(minY, y + piece.bounds.y);
    maxX = Math.max(maxX, x + piece.bounds.x + piece.bounds.width);
    maxY = Math.max(maxY, y + piece.bounds.y + piece.bounds.height);
  });
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}
