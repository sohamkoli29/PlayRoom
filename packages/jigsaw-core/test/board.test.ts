import { describe, expect, it } from "vitest";
import { Board, generatePuzzle } from "../src/index.ts";

// 4 × 3 grid of 300 × 300 cells: piece 0 is top-left, 1 is right of it, 4 is below it.
const puzzle = generatePuzzle({ seed: 3, imageWidth: 1200, imageHeight: 900, pieceCount: 12 });

function fresh() {
  return new Board(puzzle);
}

describe("Board", () => {
  it("starts with every piece at its seeded spot, alone and unplaced", () => {
    const board = fresh();
    expect(board.size).toBe(12);
    expect(board.positions()).toEqual(puzzle.pieces.map((p) => p.start));
    expect(board.groupMembers(5)).toEqual([5]);
    expect(board.placedCount).toBe(0);
  });

  it("places a piece dropped near its true spot", () => {
    const board = fresh();
    const out = board.drop(5, 300 + 8, 300 - 6);
    expect(out.placed).toEqual([5]);
    expect(out.joined).toBeNull();
    expect(board.position(5)).toEqual({ x: 300, y: 300 });
    expect(board.isPlaced(5)).toBe(true);
    // Placed pieces never move again.
    expect(board.moveTo(5, 0, 0)).toEqual([]);
    expect(board.drop(5, 2000, 2000).placed).toEqual([]);
    expect(board.position(5)).toEqual({ x: 300, y: 300 });
  });

  it("joins true neighbours off the board, exactly aligned, and moves them together", () => {
    const board = fresh();
    board.moveTo(0, -900, 100);
    const out = board.drop(1, -900 + 300 + 7, 100 - 5);
    expect(out.placed).toEqual([]);
    expect(out.joined?.pieceIds.sort()).toEqual([0, 1]);
    expect(board.position(1)).toEqual({ x: -600, y: 100 });
    expect(board.groupOf(0)).toBe(board.groupOf(1));

    board.moveTo(0, -2000, -2000);
    expect(board.position(1)).toEqual({ x: -1700, y: -2000 });
  });

  it("doesn't join pieces that aren't true neighbours", () => {
    const board = fresh();
    board.moveTo(0, -900, 100);
    const out = board.drop(2, -900 + 300, 100); // 2 belongs two cells right of 0
    expect(out.joined).toBeNull();
  });

  it("skips joins the caller refuses (a group someone else holds)", () => {
    const board = fresh();
    board.moveTo(0, -900, 100);
    const out = board.drop(1, -600, 100, (g) => g !== board.groupOf(0));
    expect(out.joined).toBeNull();
  });

  it("places a whole group when it is dropped on its spot", () => {
    const board = fresh();
    board.moveTo(0, -900, 100);
    board.drop(1, -600, 100);
    const out = board.drop(1, 300 + 5, 0 + 5);
    expect(out.placed.sort()).toEqual([0, 1]);
    expect(board.position(0)).toEqual({ x: 0, y: 0 });
    expect(board.placedCount).toBe(2);
  });

  it("never joins a loose piece to a placed one", () => {
    const board = fresh();
    board.drop(0, 0, 0); // placed
    const out = board.drop(1, 300 + 200, 0); // lined up horizontally but far from its spot
    expect(out.joined).toBeNull();
  });

  it("round-trips a snapshot, groups included", () => {
    const board = fresh();
    board.moveTo(0, -900, 100);
    board.drop(1, -600, 100);
    board.drop(11, 900, 600);
    const copy = fresh();
    copy.restore(board.snapshot());
    expect(copy.positions()).toEqual(board.positions());
    expect(copy.groupMembers(0).sort()).toEqual([0, 1]);
    expect(copy.isPlaced(11)).toBe(true);
    expect(copy.placedCount).toBe(1);
  });

  it("applies the server's join and placement decisions the same way", () => {
    const server = fresh();
    server.moveTo(4, 2000, 2000);
    const out = server.drop(0, 2000, 2000 - 300 + 4);
    const client = fresh();
    client.applyJoin(out.joined!.groupId, out.joined!.pieceIds, out.joined!.at);
    expect(client.position(0)).toEqual(server.position(0));
    expect(client.position(4)).toEqual(server.position(4));
    expect(client.groupMembers(4).sort()).toEqual([0, 4]);
    client.applyPlaced(0);
    expect(client.position(0)).toEqual({ x: 0, y: 0 });
    expect(client.placedCount).toBe(1);
  });

  it("knows when the puzzle is complete", () => {
    const board = fresh();
    for (const p of puzzle.pieces) board.drop(p.id, p.x, p.y);
    expect(board.complete).toBe(true);
  });
});
