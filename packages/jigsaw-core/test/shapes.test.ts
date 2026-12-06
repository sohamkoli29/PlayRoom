import { describe, expect, it } from "vitest";
import {
  CORNER_JITTER,
  createRng,
  drawEdgeLocal,
  generatePuzzle,
  piecePath,
  samplePieceSvg,
  puzzleOutlineSvg,
  toSvgPath,
  type CutStyle,
  type KnobStyle,
  type KnobsPerEdge,
  type Puzzle,
} from "../src/index.ts";
import { edgeMapper } from "../src/edges/warp.ts";
import { area, outline, selfIntersection } from "./geometry.ts";

const KNOBS: KnobStyle[] = ["classic", "peanut", "round", "square", "weave", "mixed"];
const CUTS: CutStyle[] = ["grid", "wavy", "random"];
const PER_EDGE: KnobsPerEdge[] = [1, 2];
const COMBOS = KNOBS.flatMap((knobStyle) =>
  PER_EDGE.flatMap((knobsPerEdge) => CUTS.map((cutStyle) => ({ knobStyle, knobsPerEdge, cutStyle }))),
);
// Landscape and portrait, few and many pieces.
const IMAGES = [
  { imageWidth: 1600, imageHeight: 1200, pieceCount: 48 },
  { imageWidth: 1200, imageHeight: 1600, pieceCount: 100 },
  { imageWidth: 1600, imageHeight: 1200, pieceCount: 300 },
];
const SEEDS = [1, 2, 3, 4];

/** Every check that says the pieces of one puzzle fit together exactly. */
function expectFits(puzzle: Puzzle) {
  let total = 0;
  for (const piece of puzzle.pieces) {
    // Neighbours share one edge definition, walked in opposite directions, with opposite tabs.
    for (const [edge, opposite] of [
      ...piece.edges.right.map((e) => [e, "left"] as const),
      ...piece.edges.bottom.map((e) => [e, "top"] as const),
    ]) {
      if (edge.kind !== "cut") continue;
      const other = puzzle.pieces[edge.neighbourId]!.edges[opposite].find(
        (e) => e.kind === "cut" && e.edge === edge.edge,
      );
      expect(other, `piece ${edge.neighbourId} shares edge ${edge.edge.id}`).toBeDefined();
      if (!other) continue;
      expect(other.kind).toBe("cut");
      if (other.kind !== "cut") continue;
      expect(other.edge).toBe(edge.edge);
      expect(other.tab).toBe(-edge.tab);
      expect(other.reversed).toBe(!edge.reversed);
    }
    const poly = outline(piece);
    // A clean outline: no knob runs into another edge or knob of the same piece.
    expect(selfIntersection(poly), `piece ${piece.id} outline crosses itself`).toBeNull();
    const a = area(poly);
    // Against the piece's own box: one cell, or two for weave pieces.
    expect(a).toBeGreaterThan(0.3 * piece.width * piece.height);
    expect(a).toBeLessThan(2 * piece.width * piece.height);
    total += a;
  }
  // Shared edges cancel out, so the pieces tile the image with no gap or overlap.
  expect(total / (puzzle.width * puzzle.height)).toBeCloseTo(1, 9);
}

describe("every knob style × knobs per edge × cut style", () => {
  it.each(COMBOS)("$knobStyle, $knobsPerEdge per edge, $cutStyle cut: pieces fit exactly", (combo) => {
    for (const image of IMAGES) {
      for (const seed of SEEDS) {
        const puzzle = generatePuzzle({ seed, ...image, ...combo });
        // The pieces cover the whole image, not a scaled copy of it.
        expect(puzzle.width).toBeCloseTo(image.imageWidth, 6);
        expect(puzzle.height).toBeCloseTo(image.imageHeight, 6);
        expectFits(puzzle);
      }
    }
  });

  it.each(COMBOS)("$knobStyle, $knobsPerEdge per edge, $cutStyle cut: same seed, same pieces", (combo) => {
    const a = generatePuzzle({ seed: 9, ...IMAGES[0]!, ...combo });
    const b = generatePuzzle({ seed: 9, ...IMAGES[0]!, ...combo });
    expect(a.pieces.map((p) => toSvgPath(piecePath(p)))).toEqual(b.pieces.map((p) => toSvgPath(piecePath(p))));
  });
});

describe("knob styles", () => {
  const make = (knobStyle: KnobStyle, knobsPerEdge: KnobsPerEdge = 1) =>
    generatePuzzle({ seed: 3, imageWidth: 1200, imageHeight: 900, pieceCount: 48, knobStyle, knobsPerEdge });

  it("draws different shapes for each style", () => {
    const paths = KNOBS.map((style) => toSvgPath(piecePath(make(style).pieces[9]!)));
    expect(new Set(paths).size).toBe(KNOBS.length);
  });

  it("square cuts are straight lines on a straight grid", () => {
    const puzzle = make("square");
    for (const edge of puzzle.edges) {
      expect(edge.shape).toBe("square");
      for (const s of edge.segments) {
        for (const p of [s.c1, s.c2, s.to]) {
          if (edge.orientation === "horizontal") expect(p.y).toBeCloseTo(edge.from.y, 9);
          else expect(p.x).toBeCloseTo(edge.from.x, 9);
        }
      }
    }
    for (const piece of puzzle.pieces) expect(piece.bounds).toMatchObject({ x: 0, y: 0 });
  });

  it("peanut has two lobes with a pinched neck", () => {
    // Local frame: x along the edge, y = knob height. Sample the outline's width at each height.
    const { segments } = drawEdgeLocal("peanut", 100, 100, 1, createRng(1));
    const pts = sampleLocal(segments);
    const widthAt = (h: number) => {
      const xs: number[] = [];
      for (let i = 1; i < pts.length; i++) {
        const [a, b] = [pts[i - 1]!, pts[i]!];
        if ((a.y - h) * (b.y - h) <= 0 && a.y !== b.y) xs.push(a.x + ((h - a.y) / (b.y - a.y)) * (b.x - a.x));
      }
      return xs.length >= 2 ? Math.max(...xs) - Math.min(...xs) : 0;
    };
    const top = Math.max(...pts.map((p) => p.y));
    const lower = widthAt(top * 0.35);
    const waist = Math.min(...[0.5, 0.55, 0.6].map((f) => widthAt(top * f)));
    const upper = widthAt(top * 0.78);
    expect(waist).toBeLessThan(lower * 0.85);
    expect(waist).toBeLessThan(upper * 0.85);
  });

  it("round is a near-circular bubble on a narrow neck", () => {
    const { segments } = drawEdgeLocal("round", 100, 100, 1, createRng(2));
    const pts = sampleLocal(segments).filter((p) => p.y > 3);
    const top = Math.max(...pts.map((p) => p.y));
    const xs = pts.map((p) => p.x);
    const width = Math.max(...xs) - Math.min(...xs);
    // A circle: about as wide as it is tall above the neck.
    expect(width / top).toBeGreaterThan(0.7);
    expect(width / top).toBeLessThan(1.1);
  });

  it("mixed picks classic, peanut and round per edge, from the seed", () => {
    const puzzle = make("mixed");
    const shapes = new Set(puzzle.edges.map((e) => e.shape));
    expect(shapes).toEqual(new Set(["classic", "peanut", "round"]));
    expect(make("mixed").edges.map((e) => e.shape)).toEqual(puzzle.edges.map((e) => e.shape));
  });
});

describe("knobs per edge", () => {
  it("two knobs sit at about 1/3 and 2/3 of the edge, smaller than one knob", () => {
    for (const style of ["classic", "peanut", "round"] as const) {
      const one = sampleLocal(drawEdgeLocal(style, 300, 100, 1, createRng(5)).segments);
      const two = sampleLocal(drawEdgeLocal(style, 300, 100, 2, createRng(5)).segments);
      const heightOne = Math.max(...one.map((p) => p.y));
      const firstHalf = two.filter((p) => p.x < 150);
      const secondHalf = two.filter((p) => p.x >= 150);
      const peak = (pts: { x: number; y: number }[]) => pts.reduce((a, b) => (b.y > a.y ? b : a));
      expect(peak(firstHalf).x / 300).toBeCloseTo(1 / 3, 1);
      expect(peak(secondHalf).x / 300).toBeCloseTo(2 / 3, 1);
      expect(peak(firstHalf).y).toBeLessThan(heightOne);
      // Both knobs bulge the same way (positive y here), so neighbours stay complementary.
      expect(peak(firstHalf).y).toBeGreaterThan(0);
      expect(peak(secondHalf).y).toBeGreaterThan(0);
      expect(Math.min(...two.map((p) => p.y))).toBeGreaterThan(-0.2 * heightOne);
    }
  });
});

describe("cut styles", () => {
  const make = (cutStyle: CutStyle, seed = 4) =>
    generatePuzzle({ seed, imageWidth: 1600, imageHeight: 1200, pieceCount: 100, knobStyle: "square", cutStyle });

  it("a straight grid keeps every corner on the cell lines", () => {
    const p = make("grid");
    for (const e of p.edges) {
      expect(e.from.x / p.cellW).toBeCloseTo(Math.round(e.from.x / p.cellW), 9);
      expect(e.from.y / p.cellH).toBeCloseTo(Math.round(e.from.y / p.cellH), 9);
    }
  });

  it("wavy cuts keep the grid corners but curve the lines between them", () => {
    const grid = make("grid");
    const wavy = make("wavy");
    wavy.edges.forEach((e, i) => {
      expect(e.from).toEqual(grid.edges[i]!.from);
      expect(e.to).toEqual(grid.edges[i]!.to);
    });
    const offLine = wavy.edges.filter((e) =>
      e.segments.some((s) =>
        e.orientation === "horizontal" ? Math.abs(s.to.y - e.from.y) > 1 : Math.abs(s.to.x - e.from.x) > 1,
      ),
    );
    expect(offLine.length).toBeGreaterThan(wavy.edges.length * 0.8);
    // Gentle: never more than ~11% of a cell off the straight line.
    const size = Math.min(wavy.cellW, wavy.cellH);
    for (const e of wavy.edges) {
      for (const s of e.segments) {
        const off = e.orientation === "horizontal" ? Math.abs(s.to.y - e.from.y) : Math.abs(s.to.x - e.from.x);
        expect(off).toBeLessThan(0.11 * size);
      }
    }
  });

  it("random cuts jitter inner corners by up to 20% of a cell; border corners only slide along the border", () => {
    const p = make("random");
    let moved = 0;
    const corners = p.edges.flatMap((e) => [e.from, e.to]);
    for (const c of corners) {
      const col = Math.round(c.x / p.cellW);
      const row = Math.round(c.y / p.cellH);
      const dx = c.x - col * p.cellW;
      const dy = c.y - row * p.cellH;
      expect(Math.abs(dx)).toBeLessThanOrEqual(CORNER_JITTER * p.cellW + 1e-9);
      expect(Math.abs(dy)).toBeLessThanOrEqual(CORNER_JITTER * p.cellH + 1e-9);
      if (row === 0 || row === p.rows) expect(dy).toBeCloseTo(0, 9);
      if (col === 0 || col === p.cols) expect(dx).toBeCloseTo(0, 9);
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) moved++;
    }
    expect(moved).toBeGreaterThan(corners.length * 0.5);
    // Outer corners stay put, so the finished picture is still a rectangle.
    const flats = p.pieces.flatMap((piece) =>
      Object.values(piece.edges)
        .flat()
        .flatMap((e) => (e.kind === "flat" ? [e.from, e.to] : [])),
    );
    for (const f of flats) {
      const onBorder =
        Math.abs(f.x) < 1e-9 ||
        Math.abs(f.y) < 1e-9 ||
        Math.abs(f.x - p.width) < 1e-9 ||
        Math.abs(f.y - p.height) < 1e-9;
      expect(onBorder).toBe(true);
    }
  });

  it("random cuts are also curved, and a different seed gives a different cut", () => {
    const a = make("random", 1);
    const b = make("random", 2);
    expect(JSON.stringify(a.edges.map((e) => e.from))).not.toBe(JSON.stringify(b.edges.map((e) => e.from)));
    const curved = a.edges.filter((e) => {
      const { map } = edgeMapper({
        from: e.from,
        to: e.to,
        normal: { x: 0, y: 1 },
        direction: 1,
        wave: { a1: 0, a2: 0 },
      });
      void map;
      // A straight square cut would keep every end point on the chord.
      const len = Math.hypot(e.to.x - e.from.x, e.to.y - e.from.y);
      return e.segments.some((s) => {
        const cross = ((e.to.x - e.from.x) * (s.to.y - e.from.y) - (e.to.y - e.from.y) * (s.to.x - e.from.x)) / len;
        return Math.abs(cross) > 1;
      });
    });
    expect(curved.length).toBeGreaterThan(a.edges.length * 0.8);
  });

  it("maps knobs along the curved edge: a knob rises along the curve's own normal", () => {
    const frame = {
      from: { x: 0, y: 0 },
      to: { x: 200, y: 30 },
      normal: { x: -0.148, y: 0.989 },
      direction: 1 as const,
      wave: { a1: 12, a2: -6 },
    };
    const { map, length } = edgeMapper(frame);
    for (const f of [0.25, 0.5, 0.7]) {
      const along = length * f;
      const base = map({ x: along, y: 0 });
      const tip = map({ x: along, y: 20 });
      const ahead = map({ x: along + 0.01, y: 0 });
      const behind = map({ x: along - 0.01, y: 0 });
      const tangent = { x: ahead.x - behind.x, y: ahead.y - behind.y };
      const up = { x: tip.x - base.x, y: tip.y - base.y };
      // Perpendicular to the curve, and exactly the knob's height away from it.
      expect((tangent.x * up.x + tangent.y * up.y) / Math.hypot(tangent.x, tangent.y)).toBeCloseTo(0, 3);
      expect(Math.hypot(up.x, up.y)).toBeCloseTo(20, 6);
    }
    // The ends are the shared corners.
    expect(map({ x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
    expect(map({ x: length, y: 0 }).x).toBeCloseTo(200, 9);
    expect(map({ x: length, y: 0 }).y).toBeCloseTo(30, 9);
  });
});

describe("previews", () => {
  it.each(COMBOS)("samples one piece for $knobStyle / $knobsPerEdge / $cutStyle", (combo) => {
    const s = samplePieceSvg(combo.knobStyle, combo.cutStyle, combo.knobsPerEdge);
    expect(s.d).toMatch(/^M[-\d.]+ [-\d.]+ /);
    expect(s.d.endsWith("Z")).toBe(true);
    expect(s.viewBox.split(" ")).toHaveLength(4);
  });

  it("outlines a whole puzzle over the image", () => {
    const o = puzzleOutlineSvg({
      imageWidth: 1600,
      imageHeight: 1200,
      pieceCount: 48,
      knobStyle: "classic",
      cutStyle: "grid",
      knobsPerEdge: 1,
    });
    expect(o.viewBox).toBe("0 0 1600 1200");
    expect(o.d.match(/M/g)).toHaveLength(o.cols * o.rows);
  });
});

function sampleLocal(
  segments: { c1: { x: number; y: number }; c2: { x: number; y: number }; to: { x: number; y: number } }[],
) {
  const pts = [{ x: 0, y: 0 }];
  let p0 = { x: 0, y: 0 };
  for (const s of segments) {
    for (let i = 1; i <= 20; i++) {
      const t = i / 20;
      const u = 1 - t;
      pts.push({
        x: u * u * u * p0.x + 3 * u * u * t * s.c1.x + 3 * u * t * t * s.c2.x + t * t * t * s.to.x,
        y: u * u * u * p0.y + 3 * u * u * t * s.c1.y + 3 * u * t * t * s.c2.y + t * t * t * s.to.y,
      });
    }
    p0 = s.to;
  }
  return pts;
}

describe("weave (peanut basket weave, no knobs)", () => {
  const puzzle = generatePuzzle({ seed: 9, imageWidth: 1600, imageHeight: 1200, pieceCount: 48, knobStyle: "weave" });
  const across = (p: Puzzle["pieces"][number]) => p.width > p.height;

  it("makes two-cell pieces in 2 × 2 blocks that alternate across and down", () => {
    // The pieces cover the whole image.
    expect(puzzle.cols * puzzle.cellW).toBeCloseTo(1600);
    expect(puzzle.rows * puzzle.cellH).toBeCloseTo(1200);
    expect(puzzle.width).toBe(1600);
    expect(puzzle.height).toBe(1200);
    expect(puzzle.cols % 2).toBe(0);
    expect(puzzle.rows % 2).toBe(0);
    expect(puzzle.pieces).toHaveLength((puzzle.cols * puzzle.rows) / 2);
    expect(puzzle.pieces.length).toBeGreaterThanOrEqual(40);
    expect(puzzle.pieces.length).toBeLessThanOrEqual(56);
    for (const piece of puzzle.pieces) {
      const cells = (piece.width / puzzle.cellW) * (piece.height / puzzle.cellH);
      expect(cells).toBeCloseTo(2);
      const blockAcross = (Math.floor(piece.row / 2) + Math.floor(piece.col / 2)) % 2 === 0;
      expect(across(piece)).toBe(blockAcross);
      // A long side has two cuts (or borders), a short side one.
      expect(piece.edges.top).toHaveLength(across(piece) ? 2 : 1);
      expect(piece.edges.right).toHaveLength(across(piece) ? 1 : 2);
    }
    const n = puzzle.pieces.filter(across).length;
    expect(Math.abs(n - puzzle.pieces.length / 2)).toBeLessThanOrEqual(puzzle.pieces.length / 6);
  });

  it("never cuts inside a piece, and every cut is one smooth hump", () => {
    const used = new Set(
      puzzle.pieces
        .flatMap((p) => Object.values(p.edges).flat())
        .filter((e) => e.kind === "cut")
        .map((e) => e.edge),
    );
    expect(used.size).toBe(puzzle.edges.length);
    for (const edge of puzzle.edges) {
      expect(edge.shape).toBe("weave");
      expect(edge.segments).toHaveLength(2);
      const len = Math.hypot(edge.to.x - edge.from.x, edge.to.y - edge.from.y);
      const nx = -(edge.to.y - edge.from.y) / len;
      const ny = (edge.to.x - edge.from.x) / len;
      const peak = Math.abs((edge.segments[0]!.to.x - edge.from.x) * nx + (edge.segments[0]!.to.y - edge.from.y) * ny);
      const cell = Math.min(puzzle.cellW, puzzle.cellH);
      expect(peak / cell).toBeGreaterThan(0.15);
      expect(peak / cell).toBeLessThan(0.25);
    }
  });

  it("alternates the humps along each cut line, so the lines read as waves", () => {
    for (const edge of puzzle.edges) {
      const m = /^([hv])(\d+)-(\d+)$/.exec(edge.id)!;
      const [r, c] = [Number(m[2]), Number(m[3])];
      const before = m[1] === "h" ? r - 1 + c : r + c - 1;
      expect(edge.direction).toBe((before % 2 === 0) === (m[1] === "h") ? -1 : 1);
    }
  });

  it("previews a piece from the middle of a weave", () => {
    const { d } = samplePieceSvg("weave", "grid", 1);
    expect(d.match(/C/g)!.length).toBeGreaterThanOrEqual(12); // 6 cuts × 2 curves
  });
});
