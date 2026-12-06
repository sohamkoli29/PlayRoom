import { describe, expect, it } from "vitest";
import {
  createRng,
  generatePuzzle,
  gridFor,
  piecePath,
  toSvgPath,
  type Puzzle,
} from "../src/index.ts";

const make = (pieceCount: number, seed: number | string = 42, w = 2048, h = 1152): Puzzle =>
  generatePuzzle({ seed, imageWidth: w, imageHeight: h, pieceCount, knobStyle: "classic" });

describe("createRng", () => {
  it("repeats the same sequence for the same seed", () => {
    const a = createRng(123);
    const b = createRng(123);
    expect(Array.from({ length: 20 }, a.next)).toEqual(Array.from({ length: 20 }, b.next));
  });

  it("differs between seeds, and string seeds work", () => {
    expect(createRng(1).next()).not.toBe(createRng(2).next());
    expect(createRng("abc").next()).toBe(createRng("abc").next());
  });
});

describe("gridFor", () => {
  it.each([
    [12, 2048, 1152],
    [48, 2048, 1152],
    [300, 2048, 1152],
    [48, 1536, 2048],
    [100, 1000, 1000],
  ])("gets close to %i pieces with near-square cells (%ix%i)", (count, w, h) => {
    const g = gridFor(count, w, h);
    expect(Math.abs(g.cols * g.rows - count) / count).toBeLessThan(0.15);
    expect(g.cellW / g.cellH).toBeGreaterThan(0.75);
    expect(g.cellW / g.cellH).toBeLessThan(1.34);
    expect(g.cellW * g.cols).toBeCloseTo(w);
    expect(g.cellH * g.rows).toBeCloseTo(h);
  });

  it("gives a square image a square grid", () => {
    expect(gridFor(100, 800, 800)).toMatchObject({ cols: 10, rows: 10 });
  });
});

describe("generatePuzzle", () => {
  it("gives identical output for the same seed", () => {
    const a = make(48, 7);
    const b = make(48, 7);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a.pieces.map((p) => toSvgPath(piecePath(p)))).toEqual(
      b.pieces.map((p) => toSvgPath(piecePath(p))),
    );
  });

  it("gives different shapes for a different seed", () => {
    expect(JSON.stringify(make(48, 7).edges)).not.toBe(JSON.stringify(make(48, 8).edges));
  });

  it.each([12, 48, 300])("counts corners, edges and inner pieces right (%i)", (count) => {
    const { pieces, cols, rows } = make(count);
    expect(pieces).toHaveLength(cols * rows);
    const of = (type: string) => pieces.filter((p) => p.type === type).length;
    expect(of("corner")).toBe(4);
    expect(of("edge")).toBe(2 * (cols - 2) + 2 * (rows - 2));
    expect(of("inner")).toBe((cols - 2) * (rows - 2));
  });

  it("gives neighbours complementary edges (tab +1 against blank −1)", () => {
    const puzzle = make(300, 99);
    for (const piece of puzzle.pieces) {
      for (const [edge, opposite] of [
        ...piece.edges.right.map((e) => [e, "left"] as const),
        ...piece.edges.bottom.map((e) => [e, "top"] as const),
      ]) {
        if (edge.kind !== "cut") continue;
        const other = puzzle.pieces[edge.neighbourId]!.edges[opposite].find((e) => e.kind === "cut" && e.edge === edge.edge)!;
        expect(other.kind).toBe("cut");
        if (other.kind !== "cut") continue;
        expect(other.edge).toBe(edge.edge); // one shared definition
        expect(other.tab).toBe(-edge.tab);
        expect(other.reversed).toBe(!edge.reversed);
      }
    }
  });

  it("uses tabs and blanks in roughly equal numbers", () => {
    const { edges } = make(300, 5);
    const up = edges.filter((e) => e.direction === 1).length;
    expect(up / edges.length).toBeGreaterThan(0.35);
    expect(up / edges.length).toBeLessThan(0.65);
  });

  it("puts each piece's correct position on its cell and its outline in its bounds", () => {
    const puzzle = make(48);
    for (const piece of puzzle.pieces) {
      expect(piece.x).toBeCloseTo(piece.col * puzzle.cellW);
      expect(piece.y).toBeCloseTo(piece.row * puzzle.cellH);
      for (const c of piecePath(piece)) {
        if (c.type === "closePath") continue;
        expect(c.x).toBeGreaterThanOrEqual(piece.bounds.x - 1e-9);
        expect(c.y).toBeGreaterThanOrEqual(piece.bounds.y - 1e-9);
        expect(c.x).toBeLessThanOrEqual(piece.bounds.x + piece.bounds.width + 1e-9);
        expect(c.y).toBeLessThanOrEqual(piece.bounds.y + piece.bounds.height + 1e-9);
      }
      // Knobs overhang the cell on cut sides only.
      if (piece.edges.top[0]!.kind === "flat") expect(piece.bounds.y).toBeCloseTo(0);
      if (piece.edges.left[0]!.kind === "flat") expect(piece.bounds.x).toBeCloseTo(0);
    }
  });

  it("draws a closed outline that starts and ends at the cell's top-left", () => {
    const [first] = make(12).pieces;
    const path = piecePath(first!);
    expect(path[0]).toEqual({ type: "moveTo", x: 0, y: 0 });
    expect(path.at(-1)).toEqual({ type: "closePath" });
    const last = path.at(-2)!;
    expect(last.type !== "closePath" && [last.x, last.y]).toEqual([0, 0]);
  });

  it.each([12, 48, 300])("never scatters a piece onto the target area (%i)", (count) => {
    for (const seed of [1, 2, 3]) {
      const puzzle = make(count, seed, 1536, 2048);
      for (const p of puzzle.pieces) {
        const left = p.start.x + p.bounds.x;
        const top = p.start.y + p.bounds.y;
        const outside =
          left + p.bounds.width <= 0 ||
          left >= puzzle.width ||
          top + p.bounds.height <= 0 ||
          top >= puzzle.height;
        expect(outside).toBe(true);
        // ...and stays inside the reported bounds.
        expect(left).toBeGreaterThanOrEqual(puzzle.bounds.x - 1e-9);
        expect(top).toBeGreaterThanOrEqual(puzzle.bounds.y - 1e-9);
      }
    }
  });

  it("accepts every Milestone 10 setting", () => {
    const base = { seed: 1, imageWidth: 800, imageHeight: 600, pieceCount: 12 };
    for (const knobStyle of ["peanut", "round", "square", "mixed"] as const) {
      expect(generatePuzzle({ ...base, knobStyle }).knobStyle).toBe(knobStyle);
    }
    expect(generatePuzzle({ ...base, cutStyle: "wavy" }).cutStyle).toBe("wavy");
    expect(generatePuzzle({ ...base, cutStyle: "random" }).cutStyle).toBe("random");
    expect(generatePuzzle({ ...base, knobsPerEdge: 2 }).knobsPerEdge).toBe(2);
    expect(generatePuzzle({ ...base, rotation: true }).rotation).toBe(true);
  });
});
