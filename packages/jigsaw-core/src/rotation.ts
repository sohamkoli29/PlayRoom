import type { Piece, Point, Rect, Rotation } from "./types.ts";

export const ROTATIONS: readonly Rotation[] = [0, 1, 2, 3];

/** Normalises any whole number of quarter turns to 0–3. */
export function toRotation(turns: number): Rotation {
  return (((Math.round(turns) % 4) + 4) % 4) as Rotation;
}

/** Turns a vector by `r` quarter turns clockwise on screen (y points down). */
export function rotateVector(v: Point, r: Rotation): Point {
  switch (r) {
    case 0:
      return { x: v.x, y: v.y };
    case 1:
      return { x: -v.y, y: v.x };
    case 2:
      return { x: -v.x, y: -v.y };
    case 3:
      return { x: v.y, y: -v.x };
  }
}

/** Rotation in degrees, for Konva or CSS. */
export const rotationDegrees = (r: Rotation) => r * 90;

/**
 * A piece's outline box when it is turned by `r` around its cell's centre,
 * relative to its (unturned) cell top-left, like `piece.bounds`.
 */
export function rotatedBounds(piece: Pick<Piece, "bounds" | "width" | "height">, r: Rotation): Rect {
  if (r === 0) return { ...piece.bounds };
  const cx = piece.width / 2;
  const cy = piece.height / 2;
  const b = piece.bounds;
  const corners = [
    { x: b.x, y: b.y },
    { x: b.x + b.width, y: b.y },
    { x: b.x, y: b.y + b.height },
    { x: b.x + b.width, y: b.y + b.height },
  ].map((c) => {
    const v = rotateVector({ x: c.x - cx, y: c.y - cy }, r);
    return { x: cx + v.x, y: cy + v.y };
  });
  const xs = corners.map((c) => c.x);
  const ys = corners.map((c) => c.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/**
 * Where `other`'s top-left sits relative to `piece`'s top-left when both are
 * turned `r` around their own centres and still fit together. For equal-sized
 * pieces this is just the turned offset; two-cell weave pieces need the centres.
 */
export function rotatedOffset(
  piece: Pick<Piece, "x" | "y" | "width" | "height">,
  other: Pick<Piece, "x" | "y" | "width" | "height">,
  r: Rotation,
): Point {
  const v = rotateVector(
    {
      x: other.x + other.width / 2 - (piece.x + piece.width / 2),
      y: other.y + other.height / 2 - (piece.y + piece.height / 2),
    },
    r,
  );
  return { x: v.x + piece.width / 2 - other.width / 2, y: v.y + piece.height / 2 - other.height / 2 };
}
