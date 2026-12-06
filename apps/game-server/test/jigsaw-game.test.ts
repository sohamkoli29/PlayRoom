import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generatePuzzle } from "@playroom/jigsaw-core";
import { JigsawEvents as E, type JigsawStatePayload } from "@playroom/shared";
import type { FinalScore, GameContext, GameOverExtra, GamePlayer } from "../src/games/GameModule.ts";
import { JigsawGame } from "../src/games/jigsaw/JigsawGame.ts";

type Sent = { to: string; event: string; payload: unknown; volatile?: boolean; except?: string };

function setup(settings: Record<string, unknown> = { pieceCount: 12 }) {
  const players: GamePlayer[] = [
    { id: "a", name: "Ana", image: null, online: true },
    { id: "b", name: "Ben", image: null, online: true },
  ];
  const sent: Sent[] = [];
  let ended: { scores: FinalScore[]; extra?: GameOverExtra } | null = null;
  const ctx: GameContext<unknown> = {
    roomCode: "ABCDEF",
    settings,
    players: () => players,
    broadcast: (event, payload, options) =>
      sent.push({ to: "room", event, payload, volatile: options?.volatile, except: options?.except }),
    sendTo: (userId, event, payload) => sent.push({ to: userId, event, payload }),
    endGame: (scores, extra) => {
      ended = { scores, extra };
    },
  };
  const game = new JigsawGame();
  game.onInit(ctx);
  const init = sent.find((s) => s.event === E.Init)!.payload as JigsawStatePayload;
  // The client's view of the same puzzle, cut from the seed alone.
  const puzzle = generatePuzzle({
    seed: init.seed,
    imageWidth: init.imageWidth,
    imageHeight: init.imageHeight,
    pieceCount: init.pieceCount,
  });
  const of = (event: string) => sent.filter((s) => s.event === event);
  return { game, ctx, sent, players, init, puzzle, of, ended: () => ended };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("JigsawGame", () => {
  it("refuses settings Milestone 8 can't play", () => {
    const game = new JigsawGame();
    expect(game.validateSettings({ pieceCount: 100 })).toBeNull();
    expect(game.validateSettings({ knobStyle: "peanut" })).toMatch(/Milestone 10/);
    expect(game.validateSettings({ rotation: true })).toMatch(/Milestone 10/);
    expect(game.validateSettings({ pieceCount: 7 })).toMatch(/piece count/i);
  });

  it("sends jigsaw:init with a seed every client can cut the same puzzle from", () => {
    const { init, puzzle } = setup({ pieceCount: 100 });
    expect(init.pieces).toHaveLength(puzzle.pieces.length);
    expect(init.pieces.map((p) => ({ x: p.x, y: p.y }))).toEqual(puzzle.pieces.map((p) => p.start));
    expect(init.cols).toBe(puzzle.cols);
    expect(init.seats.map((s) => [s.userId, s.colour])).toEqual([["a", 0], ["b", 1]]);
    expect(init.remainingMs).toBeNull();
  });

  it("locks a group to the first grabber and denies the second", () => {
    const { game, ctx, of } = setup();
    game.onEvent(ctx, "a", E.PieceGrab, { pieceId: 3 });
    game.onEvent(ctx, "b", E.PieceGrab, { pieceId: 3 });
    expect(of(E.Held).map((s) => s.payload)).toEqual([{ pieceId: 3, by: "a" }]);
    expect(of(E.GrabDenied)).toEqual([{ to: "b", event: E.GrabDenied, payload: { pieceId: 3, heldBy: "a" } }]);
  });

  it("ignores moves from anyone but the lock owner, and forged events", () => {
    const { game, ctx, sent, init } = setup();
    const before = init.pieces[3]!;
    game.onEvent(ctx, "b", E.PieceMove, { pieceId: 3, x: 0, y: 0 });
    game.onEvent(ctx, "b", E.PiecePlaced, { pieceId: 3, by: "b", points: 999 });
    game.onEvent(ctx, "b", E.PieceMove, { pieceId: "3", x: "a" });
    vi.advanceTimersByTime(100);
    expect(game.getState().pieces[3]).toMatchObject({ x: before.x, y: before.y, placed: false });
    expect(sent.filter((s) => s.event === E.PieceMoved)).toHaveLength(0);
  });

  it("batches moves per 50 ms tick, volatile, to everyone but the mover, at 20/s at most", () => {
    const { game, ctx, of } = setup();
    game.onEvent(ctx, "a", E.PieceGrab, { pieceId: 3 });
    for (let i = 0; i < 5; i++) game.onEvent(ctx, "a", E.PieceMove, { pieceId: 3, x: -500 - i, y: -500 });
    vi.advanceTimersByTime(50);
    const moved = of(E.PieceMoved);
    expect(moved).toHaveLength(1);
    expect(moved[0]).toMatchObject({ volatile: true, except: "a", payload: { pieceId: 3, x: -504, y: -500, by: "a" } });

    // 40 moves in one second: only 20 count.
    for (let i = 0; i < 40; i++) game.onEvent(ctx, "a", E.PieceMove, { pieceId: 3, x: -600 - i, y: -500 });
    expect(game.getState().pieces[3]!.x).toBe(-600 - 14); // 5 earlier + 15 more = 20
  });

  it("clamps moves to the play area", () => {
    const { game, ctx } = setup();
    game.onEvent(ctx, "a", E.PieceGrab, { pieceId: 3 });
    game.onEvent(ctx, "a", E.PieceMove, { pieceId: 3, x: 900_000, y: -900_000 });
    const { x, y } = game.getState().pieces[3]!;
    expect(x).toBeLessThan(20_000);
    expect(y).toBeGreaterThan(-20_000);
  });

  it("places a group dropped near its spot, joins neighbours, and always releases the lock", () => {
    const { game, ctx, of, puzzle } = setup();
    const p0 = puzzle.pieces[0]!;
    const p1 = puzzle.pieces[1]!;
    // Join 1 onto 0 off the board.
    game.onEvent(ctx, "a", E.PieceGrab, { pieceId: 0 });
    game.onEvent(ctx, "a", E.PieceDrop, { pieceId: 0, x: puzzle.bounds.x - 100, y: 0 });
    game.onEvent(ctx, "a", E.PieceGrab, { pieceId: 1 });
    game.onEvent(ctx, "a", E.PieceDrop, { pieceId: 1, x: puzzle.bounds.x - 100 + (p1.x - p0.x) + 4, y: 3 });
    const snapped = of(E.PieceSnapped).at(-1)!.payload as { pieceIds: number[]; groupId: number };
    expect([...snapped.pieceIds].sort()).toEqual([0, 1]);

    // Drop the pair on its spot: both are placed by "b".
    game.onEvent(ctx, "b", E.PieceGrab, { pieceId: 0 });
    game.onEvent(ctx, "b", E.PieceDrop, { pieceId: 0, x: p0.x + 5, y: p0.y - 5 });
    expect(of(E.PiecePlaced).map((s) => s.payload)).toEqual([
      expect.objectContaining({ by: "b", points: 0 }),
      expect.objectContaining({ by: "b", points: 0 }),
    ]);
    expect(of(E.Held).filter((s) => (s.payload as { by: string | null }).by === null)).toHaveLength(3);

    // Placed pieces can't be grabbed again.
    game.onEvent(ctx, "a", E.PieceGrab, { pieceId: 1 });
    expect(of(E.GrabDenied).at(-1)!.payload).toEqual({ pieceId: 1, heldBy: null });
    expect(game.getState().seats.find((s) => s.userId === "b")!.placed).toBe(2);
  });

  it("won't join a group someone else is holding", () => {
    const { game, ctx, of, puzzle } = setup();
    const p0 = puzzle.pieces[0]!;
    const p1 = puzzle.pieces[1]!;
    game.onEvent(ctx, "a", E.PieceGrab, { pieceId: 0 });
    game.onEvent(ctx, "a", E.PieceMove, { pieceId: 0, x: puzzle.bounds.x - 100, y: 0 });
    game.onEvent(ctx, "b", E.PieceGrab, { pieceId: 1 });
    game.onEvent(ctx, "b", E.PieceDrop, { pieceId: 1, x: puzzle.bounds.x - 100 + (p1.x - p0.x), y: 0 });
    expect(of(E.PieceSnapped)).toHaveLength(0);
  });

  it("releases a lock after 10 s without moves, and all locks when a player disconnects", () => {
    const { game, ctx, of } = setup();
    game.onEvent(ctx, "a", E.PieceGrab, { pieceId: 3 });
    vi.advanceTimersByTime(9_000);
    expect(game.getState().held).toHaveLength(1);
    vi.advanceTimersByTime(2_000);
    expect(game.getState().held).toHaveLength(0);
    expect(of(E.Held).at(-1)!.payload).toEqual({ pieceId: 3, by: null });

    game.onEvent(ctx, "b", E.PieceGrab, { pieceId: 4 });
    game.onDisconnect(ctx, "b");
    expect(game.getState().held).toHaveLength(0);
  });

  it("answers a drop without a lock by resending the board to that player", () => {
    const { game, ctx, sent } = setup();
    game.onEvent(ctx, "b", E.PieceDrop, { pieceId: 2, x: 0, y: 0 });
    expect(sent.at(-1)).toMatchObject({ to: "b", event: E.State });
  });

  it("sends late joiners the full state and gives them a seat colour", () => {
    const { game, ctx, sent, players } = setup();
    players.push({ id: "c", name: "Cy", image: null, online: true });
    game.onJoin(ctx, "c");
    const seats = sent.find((s) => s.event === E.Seats)!.payload as { seats: { userId: string; colour: number }[] };
    expect(seats.seats.find((s) => s.userId === "c")!.colour).toBe(2);
    expect(sent.at(-1)).toMatchObject({ to: "c", event: E.State });
  });

  it("ends the game with placed counts when the last piece is placed", () => {
    const { game, ctx, puzzle, ended } = setup();
    for (const p of puzzle.pieces) {
      game.onEvent(ctx, "a", E.PieceGrab, { pieceId: p.id });
      game.onEvent(ctx, "a", E.PieceDrop, { pieceId: p.id, x: p.x, y: p.y });
    }
    expect(ended()?.extra?.reason).toBe("completed");
    expect(ended()?.scores).toEqual([
      { userId: "a", score: 0, placed: 12 },
      { userId: "b", score: 0, placed: 0 },
    ]);
    expect(ended()?.extra?.placedBy?.[0]).toEqual({ userId: "a", placed: 12 });
  });

  it("ends the game when the time limit runs out", () => {
    const { ended, init } = setup({ pieceCount: 12, timeLimit: 10 });
    expect(init.remainingMs).toBe(600_000);
    vi.advanceTimersByTime(599_000);
    expect(ended()).toBeNull();
    vi.advanceTimersByTime(1_000);
    expect(ended()?.extra?.reason).toBe("time-up");
  });
});
