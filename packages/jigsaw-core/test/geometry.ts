import { piecePath, type Piece, type Point } from "../src/index.ts";

/** A piece's outline in board units, sampled along every curve. */
export function outline(piece: Piece, samples = 6): Point[] {
  const pts: Point[] = [];
  let cur: Point = { x: 0, y: 0 };
  for (const c of piecePath(piece)) {
    if (c.type === "moveTo") {
      cur = { x: c.x, y: c.y };
      pts.push(cur);
    } else if (c.type === "lineTo") {
      cur = { x: c.x, y: c.y };
      pts.push(cur);
    } else if (c.type === "bezierCurveTo") {
      const p0 = cur;
      for (let i = 1; i <= samples; i++) {
        const t = i / samples;
        const u = 1 - t;
        pts.push({
          x: u * u * u * p0.x + 3 * u * u * t * c.cp1x + 3 * u * t * t * c.cp2x + t * t * t * c.x,
          y: u * u * u * p0.y + 3 * u * u * t * c.cp1y + 3 * u * t * t * c.cp2y + t * t * t * c.y,
        });
      }
      cur = { x: c.x, y: c.y };
    }
  }
  // Closed: drop the repeated start point.
  const first = pts[0]!;
  const last = pts.at(-1)!;
  if (Math.hypot(first.x - last.x, first.y - last.y) < 1e-6) pts.pop();
  return pts.map((p) => ({ x: p.x + piece.x, y: p.y + piece.y }));
}

/** Signed area (positive = clockwise on screen, where y points down). */
export function area(poly: Point[]): number {
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

function cross(o: Point, a: Point, b: Point) {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}
function segmentsCross(a: Point, b: Point, c: Point, d: Point) {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

/** The first pair of crossing outline segments, or null for a simple polygon. */
export function selfIntersection(poly: Point[]): [number, number] | null {
  const n = poly.length;
  const CHUNK = 8;
  const boxes: { i0: number; i1: number; minX: number; minY: number; maxX: number; maxY: number }[] = [];
  for (let i0 = 0; i0 < n; i0 += CHUNK) {
    const i1 = Math.min(n, i0 + CHUNK);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = i0; i <= i1; i++) {
      const p = poly[i % n]!;
      minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
    }
    boxes.push({ i0, i1, minX, minY, maxX, maxY });
  }
  for (let a = 0; a < boxes.length; a++) {
    for (let b = a; b < boxes.length; b++) {
      const A = boxes[a]!;
      const B = boxes[b]!;
      if (A.maxX < B.minX || B.maxX < A.minX || A.maxY < B.minY || B.maxY < A.minY) continue;
      for (let i = A.i0; i < A.i1; i++) {
        for (let j = Math.max(B.i0, i + 2); j < B.i1; j++) {
          if (i === 0 && j === n - 1) continue; // neighbours across the start point
          if (segmentsCross(poly[i]!, poly[(i + 1) % n]!, poly[j]!, poly[(j + 1) % n]!)) return [i, j];
        }
      }
    }
  }
  return null;
}
