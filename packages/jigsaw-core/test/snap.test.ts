import { describe, expect, it } from "vitest";
import {
  findJoinableNeighbours,
  generatePuzzle,
  isNearCorrect,
  snapToleranceFor,
  type Point,
} from "../src/index.ts";

const puzzle = generatePuzzle({ seed: 3, imageWidth: 1200, imageHeight: 900, pieceCount: 12 });
// 4 × 3 grid of 300 × 300 cells: piece 0 is top-left, 1 is right of it, 4 is below it.

describe("isNearCorrect", () => {
  const piece = puzzle.pieces[5]!;
  it("accepts drops within the tolerance", () => {
    expect(isNearCorrect(piece, piece.x, piece.y)).toBe(true);
    expect(isNearCorrect(piece, piece.x + 9, piece.y - 12)).toBe(true); // 15 away
    expect(isNearCorrect(piece, piece.x + 15, piece.y)).toBe(true);
  });
  it("rejects drops outside it", () => {
    expect(isNearCorrect(piece, piece.x + 12, piece.y + 10)).toBe(false); // ~15.6
    expect(isNearCorrect(piece, piece.x + 30, piece.y, 25)).toBe(false);
    expect(isNearCorrect(piece, piece.x + 30, piece.y, 30)).toBe(true);
  });
});

describe("findJoinableNeighbours", () => {
  expect(puzzle.cols).toBe(4);
  const far = (id: number): Point => ({ x: 5000 + id * 1000, y: 5000 });

  it("joins a true neighbour dropped at the right offset, and says how far to nudge", () => {
    const positions: Record<number, Point> = {};
    puzzle.pieces.forEach((p) => (positions[p.id] = far(p.id)));
    positions[0] = { x: -800, y: 100 };
    positions[1] = { x: -800 + 300 + 6, y: 100 - 4 }; // right of piece 0, slightly off

    const joins = findJoinableNeighbours(puzzle, [1], positions);
    expect(joins).toHaveLength(1);
    expect(joins[0]).toMatchObject({ pieceId: 1, neighbourId: 0 });
    expect(joins[0]!.dx).toBeCloseTo(-6);
    expect(joins[0]!.dy).toBeCloseTo(4);
  });

  it("ignores non-neighbours, wrong sides and pieces already in the group", () => {
    const positions: Record<number, Point> = {};
    puzzle.pieces.forEach((p) => (positions[p.id] = far(p.id)));
    positions[0] = { x: 0, y: 0 };
    positions[2] = { x: 300, y: 0 }; // right offset, but 2 isn't next to 0
    positions[1] = { x: -300, y: 0 }; // neighbour, wrong side
    expect(findJoinableNeighbours(puzzle, [0], positions)).toEqual([]);

    positions[1] = { x: 300, y: 0 };
    positions[2] = { x: 600, y: 0 }; // now right of 1, which is in the group
    expect(findJoinableNeighbours(puzzle, [0, 1], positions).map((j) => j.neighbourId)).toEqual([2]);
  });

  it("respects the tolerance and sorts closest first", () => {
    const positions: Record<number, Point> = {};
    puzzle.pieces.forEach((p) => (positions[p.id] = far(p.id)));
    positions[5] = { x: 0, y: 0 };
    positions[4] = { x: -300 + 10, y: 0 }; // left of 5, 10 off
    positions[1] = { x: 0, y: -300 + 3 }; // above 5, 3 off
    positions[6] = { x: 300 + 20, y: 0 }; // right of 5, 20 off: too far
    const joins = findJoinableNeighbours(puzzle, [5], positions);
    expect(joins.map((j) => j.neighbourId)).toEqual([1, 4]);
    expect(findJoinableNeighbours(puzzle, [5], positions, 25).map((j) => j.neighbourId)).toEqual([1, 4, 6]);
  });
});

describe("snapToleranceFor", () => {
  it("is 15 board units for small pieces and 10% of a cell for big ones", () => {
    expect(snapToleranceFor({ cellW: 100, cellH: 120 })).toBe(15);
    expect(snapToleranceFor({ cellW: 300, cellH: 280 })).toBe(28);
  });
});
