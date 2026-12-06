import { describe, expect, it } from "vitest";
import {
  Board,
  generatePuzzle,
  rotateVector,
  rotatedBounds,
  rotatedOffset,
  toRotation,
  type Rotation,
} from "../src/index.ts";

// 4 × 3 grid of 300 × 300 cells with rotation on: piece 1 is right of 0, 4 is below 0.
const puzzle = generatePuzzle({ seed: 3, imageWidth: 1200, imageHeight: 900, pieceCount: 12, rotation: true });
// Same cut, rotation off.
const flat = generatePuzzle({ seed: 3, imageWidth: 1200, imageHeight: 900, pieceCount: 12 });

/** A board with every piece turned to `r` (from the seeded start). */
function boardAt(r: Rotation = 0) {
  const board = new Board(puzzle);
  board.restore(puzzle.pieces.map((p) => ({ id: p.id, x: p.start.x, y: p.start.y, g: p.id, placed: false, r })));
  return board;
}

describe("rotation helpers", () => {
  it("turns vectors clockwise on screen (y down) in quarter turns", () => {
    expect(rotateVector({ x: 1, y: 0 }, 1)).toEqual({ x: -0, y: 1 });
    expect(rotateVector({ x: 1, y: 0 }, 2)).toEqual({ x: -1, y: -0 });
    expect(rotateVector({ x: 1, y: 0 }, 3)).toEqual({ x: 0, y: -1 });
    expect(toRotation(5)).toBe(1);
    expect(toRotation(-1)).toBe(3);
  });

  it("turns a piece's outline box around its cell centre", () => {
    const piece = { width: 100, height: 60, bounds: { x: -10, y: 0, width: 120, height: 60 } };
    expect(rotatedBounds(piece, 1)).toEqual({ x: 20, y: -30, width: 60, height: 120 });
    expect(rotatedBounds(piece, 2)).toEqual({ x: -10, y: 0, width: 120, height: 60 });
  });
});

describe("seeded start rotations", () => {
  it("are all 0 with rotation off, and a seeded mix of 0/90/180/270 with it on", () => {
    expect(flat.pieces.every((p) => p.startRotation === 0)).toBe(true);
    const many = generatePuzzle({ seed: 8, imageWidth: 1600, imageHeight: 1200, pieceCount: 100, rotation: true });
    const counts = [0, 1, 2, 3].map((r) => many.pieces.filter((p) => p.startRotation === r).length);
    for (const c of counts) expect(c).toBeGreaterThan(10);
    const again = generatePuzzle({ seed: 8, imageWidth: 1600, imageHeight: 1200, pieceCount: 100, rotation: true });
    expect(again.pieces.map((p) => p.startRotation)).toEqual(many.pieces.map((p) => p.startRotation));
  });

  it("don't change the cut: the same seed gives the same shapes with rotation on or off", () => {
    expect(JSON.stringify(puzzle.edges)).toBe(JSON.stringify(flat.edges));
  });

  it.each(["peanut", "weave"] as const)(
    "start every piece clear of the board, whichever way it is turned (%s)",
    (knobStyle) => {
      for (const rotation of [true, false]) {
        const p = generatePuzzle({ seed: 2, imageWidth: 1200, imageHeight: 1600, pieceCount: 48, rotation, knobStyle });
        for (const piece of p.pieces) {
          const b = rotatedBounds(piece, piece.startRotation);
          const left = piece.start.x + b.x;
          const top = piece.start.y + b.y;
          const outside = left + b.width <= 0 || left >= p.width || top + b.height <= 0 || top >= p.height;
          expect(outside).toBe(true);
          expect(left).toBeGreaterThanOrEqual(p.bounds.x - 1e-9);
          expect(top).toBeGreaterThanOrEqual(p.bounds.y - 1e-9);
          expect(left + b.width).toBeLessThanOrEqual(p.bounds.x + p.bounds.width + 1e-9);
          expect(top + b.height).toBeLessThanOrEqual(p.bounds.y + p.bounds.height + 1e-9);
        }
      }
    },
  );

  it("the board starts with the seeded rotations, and ignores them with rotation off", () => {
    expect(new Board(puzzle).rotations()).toEqual(puzzle.pieces.map((p) => p.startRotation));
    expect(new Board(flat).rotations().every((r) => r === 0)).toBe(true);
  });
});

describe("Board with rotation", () => {
  it("turns a single piece a quarter turn around its own centre", () => {
    const board = boardAt(0);
    board.moveTo(5, -1000, 0);
    expect(board.rotate(5)).toEqual([5]);
    expect(board.rotation(5)).toBe(1);
    expect(board.position(5)).toEqual({ x: -1000, y: 0 });
    board.rotate(5);
    board.rotate(5);
    board.rotate(5);
    expect(board.rotation(5)).toBe(0);
  });

  it("refuses to turn with rotation off, or a placed piece", () => {
    const off = new Board(flat);
    expect(off.rotate(5)).toBeNull();
    const board = boardAt(0);
    board.drop(5, 300, 300);
    expect(board.isPlaced(5)).toBe(true);
    expect(board.rotate(5)).toBeNull();
  });

  it("places only unturned pieces", () => {
    const board = boardAt(1);
    expect(board.drop(5, 302, 298).placed).toEqual([]);
    expect(board.isPlaced(5)).toBe(false);
    board.rotate(5);
    board.rotate(5);
    board.rotate(5);
    expect(board.drop(5, 302, 298).placed).toEqual([5]);
    expect(board.rotation(5)).toBe(0);
  });

  it("joins neighbours only when they are turned the same way", () => {
    const board = boardAt(0);
    board.restore(board.snapshot().map((p) => (p.id === 0 ? { ...p, r: 1 } : p)));
    board.moveTo(0, -900, 100);
    // Piece 1 at the unturned offset, but 0 is turned: no join.
    expect(board.drop(1, -600, 100).joined).toBeNull();
  });

  it("joins at the correct offset in the turned frame", () => {
    const board = boardAt(1);
    board.moveTo(0, -900, 100);
    // Turned 90° clockwise, "right of 0" becomes "below 0": piece 1 belongs 300 below.
    expect(board.drop(1, -600, 100).joined).toBeNull();
    const out = board.drop(1, -900 + 6, 100 + 300 - 4);
    expect(out.joined?.pieceIds.sort()).toEqual([0, 1]);
    expect(board.position(1)).toEqual({ x: -900, y: 400 });
    // And piece 4 (below 0) belongs to the left of 0 when turned once.
    const out4 = board.drop(4, -900 - 300 + 3, 100 + 2);
    expect(out4.joined?.pieceIds.sort((a, b) => a - b)).toEqual([0, 1, 4]);
  });

  it("turns a group around its centre, keeping every member at its turned offset", () => {
    const board = boardAt(0);
    board.moveTo(0, -1000, 0);
    board.drop(1, -700, 0); // 1 joins right of 0
    board.drop(4, -1000, 300); // 4 joins below 0
    expect(board.groupMembers(0).sort((a, b) => a - b)).toEqual([0, 1, 4]);
    const centre = () => {
      const cs = [0, 1, 4].map((id) => board.position(id)).map((p) => ({ x: p.x + 150, y: p.y + 150 }));
      const xs = cs.map((c) => c.x);
      const ys = cs.map((c) => c.y);
      return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
    };
    const before = centre();
    board.rotate(1);
    expect([0, 1, 4].map((id) => board.rotation(id))).toEqual([1, 1, 1]);
    expect(centre()).toEqual(before);
    const p0 = board.position(0);
    // Turned once: 1 (was right of 0) is below it; 4 (was below) is left of it.
    expect(board.position(1)).toEqual({ x: p0.x, y: p0.y + 300 });
    expect(board.position(4)).toEqual({ x: p0.x - 300, y: p0.y });
    // Moving still moves all of them by one delta.
    board.moveTo(0, -2000, -2000);
    expect(board.position(1)).toEqual({ x: -2000, y: -1700 });
  });

  it("can turn around the held piece instead, so it stays under the finger", () => {
    const board = boardAt(0);
    board.moveTo(0, -1000, 0);
    board.drop(1, -700, 0);
    const held = board.position(1);
    board.rotate(1, "piece");
    expect(board.position(1)).toEqual(held);
    expect(board.position(0)).toEqual({ x: held.x, y: held.y - 300 });
  });

  it("a turned group placed back at rotation 0 locks in as a whole", () => {
    const board = boardAt(0);
    board.moveTo(0, -1000, 0);
    board.drop(1, -700, 0);
    for (let i = 0; i < 4; i++) board.rotate(0);
    const out = board.drop(0, 4, -3);
    expect(out.placed.sort()).toEqual([0, 1]);
  });

  it("round-trips rotations through a snapshot, and applies the server's turn", () => {
    const board = boardAt(2);
    board.moveTo(0, -1000, 0);
    const copy = new Board(puzzle);
    copy.restore(board.snapshot());
    expect(copy.rotations()).toEqual(board.rotations());
    expect(copy.positions()).toEqual(board.positions());

    // Server: group {0,1} turned to 3 with 0 at (-500, 50); the client lays the group out the same way.
    const server = boardAt(0);
    server.moveTo(0, -1000, 0);
    server.drop(1, -700, 0);
    const client = new Board(puzzle);
    client.restore(server.snapshot());
    server.rotate(0);
    server.rotate(0);
    server.rotate(0);
    client.applyRotation(0, server.rotation(0), server.position(0));
    expect(client.snapshot()).toEqual(server.snapshot());
  });
});

describe("weave: two-cell pieces turning and joining", () => {
  const weave = generatePuzzle({
    seed: 5,
    imageWidth: 1600,
    imageHeight: 1200,
    pieceCount: 24,
    knobStyle: "weave",
    rotation: true,
  });
  // Neighbouring pairs where one piece lies across and the other down (different sizes).
  const pairs = weave.pieces.flatMap((a) =>
    Object.values(a.edges)
      .flat()
      .flatMap((e) =>
        e.kind === "cut" && e.neighbourId > a.id ? [[a, weave.pieces[e.neighbourId]!, e] as const] : [],
      ),
  );
  const mixed = pairs.filter(([a, b]) => a.width > a.height !== b.width > b.height);

  /** World point of `local` (relative to the piece's top-left) for a piece at `at` turned `r`. */
  const world = (
    piece: { width: number; height: number },
    at: { x: number; y: number },
    local: { x: number; y: number },
    r: Rotation,
  ) => {
    const v = rotateVector({ x: local.x - piece.width / 2, y: local.y - piece.height / 2 }, r);
    return { x: at.x + piece.width / 2 + v.x, y: at.y + piece.height / 2 + v.y };
  };

  it("has neighbours of different sizes", () => {
    expect(mixed.length).toBeGreaterThan(5);
  });

  it("joins a turned pair only where their shared cut lines up exactly", () => {
    for (const r of [0, 1, 2, 3] as Rotation[]) {
      for (const [a, b, e] of mixed) {
        if (e.kind !== "cut") continue;
        const board = new Board(weave);
        board.restore(weave.pieces.map((p) => ({ id: p.id, x: p.start.x, y: p.start.y, g: p.id, placed: false, r })));
        const at = { x: 5000, y: 5000 };
        board.moveTo(a.id, at.x, at.y);
        // Drop b close to where the engine says it fits.
        const off = rotatedOffset(a, b, r);
        const out = board.drop(b.id, at.x + off.x + 3, at.y + off.y - 2);
        expect(out.joined, `pair ${a.id}-${b.id} at r=${r}`).not.toBeNull();
        // And that spot really is where the shared cut coincides on screen.
        const pa = board.position(a.id);
        const pb = board.position(b.id);
        const mid = e.edge.segments[0]!.to; // a point on the shared cut, in board units
        const fromA = world(a, pa, { x: mid.x - a.x, y: mid.y - a.y }, r);
        const fromB = world(b, pb, { x: mid.x - b.x, y: mid.y - b.y }, r);
        expect(fromA.x).toBeCloseTo(fromB.x, 6);
        expect(fromA.y).toBeCloseTo(fromB.y, 6);
      }
    }
  });

  it("keeps a joined mixed pair fitted through four group turns", () => {
    const [a, b] = mixed[0]!;
    const board = new Board(weave);
    board.restore(weave.pieces.map((p) => ({ id: p.id, x: p.start.x, y: p.start.y, g: p.id, placed: false, r: 0 })));
    board.moveTo(a.id, 4000, 4000);
    const off0 = rotatedOffset(a, b, 0);
    expect(board.drop(b.id, 4000 + off0.x, 4000 + off0.y).joined).not.toBeNull();
    for (let turn = 1; turn <= 4; turn++) {
      board.rotate(a.id);
      const r = toRotation(turn);
      const off = rotatedOffset(a, b, r);
      const pa = board.position(a.id);
      const pb = board.position(b.id);
      expect(pb.x - pa.x).toBeCloseTo(off.x, 6);
      expect(pb.y - pa.y).toBeCloseTo(off.y, 6);
      expect(board.rotation(a.id)).toBe(r);
    }
  });

  it("places a weave piece only upright, on its own spot", () => {
    const board = new Board(weave);
    board.restore(weave.pieces.map((p) => ({ id: p.id, x: p.start.x, y: p.start.y, g: p.id, placed: false, r: 1 })));
    const p = mixed[0]![0];
    expect(board.drop(p.id, p.x, p.y).placed).toEqual([]);
    board.rotate(p.id);
    board.rotate(p.id);
    board.rotate(p.id);
    expect(board.drop(p.id, p.x + 2, p.y + 2).placed).toEqual([p.id]);
  });
});
