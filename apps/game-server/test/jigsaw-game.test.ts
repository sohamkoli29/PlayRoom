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
    knobStyle: init.knobStyle,
    knobsPerEdge: init.knobsPerEdge,
    cutStyle: init.cutStyle,
    rotation: init.rotation,
  });
  const of = (event: string) => sent.filter((s) => s.event === event);
  return { game, ctx, sent, players, init, puzzle, of, ended: () => ended };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("JigsawGame", () => {
  it("accepts every Milestone 10 setting, but not a deleted upload or a bad piece count", () => {
    const game = new JigsawGame();
    expect(game.validateSettings({ pieceCount: 100 })).toBeNull();
    expect(game.validateSettings({ knobStyle: "peanut", knobsPerEdge: 2, cutStyle: "random", rotation: true })).toBeNull();
    expect(game.validateSettings({ image: { source: "upload", url: null, publicId: null } })).toMatch(/new photo or poster/);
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
    // Piece 0 is a corner (+25), piece 1 an edge (+15); both go to the dropper.
    expect(of(E.PiecePlaced).map((s) => s.payload)).toEqual([
      { pieceId: 1, by: "b", points: 15, multiplier: 1 },
      { pieceId: 0, by: "b", points: 25, multiplier: 1 },
    ]);
    expect(of(E.PieceSnapped).at(-1)!.payload).toMatchObject({ by: "a", points: 5 });
    expect(of(E.ScoreUpdate).map((s) => s.payload)).toEqual([
      { userId: "a", score: 5, streak: 0, bestStreak: 0 },
      { userId: "b", score: 40, streak: 1, bestStreak: 1 },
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
    // 4 corners (25), 6 edges (15), 2 inner (10); the first two drops are
    // unboosted, the other ten get ×1.5 (Math.round per piece). +50 each at the end.
    const kinds = puzzle.pieces.map((p) => p.type);
    const base = { corner: 25, edge: 15, inner: 10 } as const;
    const placement = kinds.reduce((sum, k, i) => sum + (i < 2 ? base[k] : Math.round(base[k] * 1.5)), 0);
    expect(ended()?.scores).toEqual([
      {
        userId: "a",
        score: placement + 50,
        placed: 12,
        bestStreak: 12,
        badges: ["mvp", "edge-master", "speed-demon", "finisher"],
      },
      { userId: "b", score: 50, placed: 0, bestStreak: 0, badges: [] },
    ]);
    expect(ended()?.extra?.placedBy?.[0]).toEqual({ userId: "a", placed: 12 });
    expect(ended()?.extra?.jigsaw).toMatchObject({ piecesPlaced: 12, piecesTotal: 12 });
  });

  it("ends the game when the time limit runs out", () => {
    const { ended, init } = setup({ pieceCount: 12, timeLimit: 10 });
    expect(init.remainingMs).toBe(600_000);
    vi.advanceTimersByTime(599_000);
    expect(ended()).toBeNull();
    vi.advanceTimersByTime(1_000);
    expect(ended()?.extra?.reason).toBe("time-up");
    // No completion bonus when the time runs out.
    expect(ended()?.scores.map((s) => s.score)).toEqual([0, 0]);
  });

  it("boosts the 3rd placement within 30 s, and ends the streak after 30 s without one", () => {
    const { game, ctx, puzzle, of } = setup();
    const place = (id: number) => {
      const p = puzzle.pieces[id]!;
      game.onEvent(ctx, "a", E.PieceGrab, { pieceId: id });
      game.onEvent(ctx, "a", E.PieceDrop, { pieceId: id, x: p.x, y: p.y });
    };
    place(0);
    vi.advanceTimersByTime(29_000);
    place(1);
    vi.advanceTimersByTime(30_000);
    place(2);
    const placed = of(E.PiecePlaced).map((s) => s.payload as { pieceId: number; points: number; multiplier: number });
    expect(placed.map((p) => p.multiplier)).toEqual([1, 1, 1.5]);
    expect(of(E.ScoreUpdate).at(-1)!.payload).toMatchObject({ userId: "a", streak: 3, bestStreak: 3 });

    // 30 s more and a sweep tick: the streak is over, and everyone hears it.
    vi.advanceTimersByTime(31_000);
    expect(of(E.ScoreUpdate).at(-1)!.payload).toMatchObject({ userId: "a", streak: 0, bestStreak: 3 });
    place(3);
    expect(of(E.PiecePlaced).at(-1)!.payload).toMatchObject({ multiplier: 1 });
  });

  it("keeps scores in the full state for a refresh or a late join", () => {
    const { game, ctx, puzzle, sent } = setup();
    const p = puzzle.pieces[5]!;
    game.onEvent(ctx, "b", E.PieceGrab, { pieceId: 5 });
    game.onEvent(ctx, "b", E.PieceDrop, { pieceId: 5, x: p.x, y: p.y });
    game.onJoin(ctx, "b");
    const state = sent.at(-1)!.payload as JigsawStatePayload;
    const kind = p.type;
    expect(state.seats.find((s) => s.userId === "b")).toMatchObject({
      placed: 1,
      score: kind === "corner" ? 25 : kind === "edge" ? 15 : 10,
      streak: 1,
      bestStreak: 1,
    });
  });

  it("ignores forged score events from a browser", () => {
    const { game, ctx, sent } = setup();
    const before = sent.length;
    game.onEvent(ctx, "a", E.ScoreUpdate, { userId: "a", score: 9999, streak: 99, bestStreak: 99 });
    game.onEvent(ctx, "a", E.PiecePlaced, { pieceId: 0, by: "a", points: 999 });
    game.onEvent(ctx, "a", E.PieceSnapped, { groupId: 0, pieceIds: [0, 1], x: 0, y: 0, by: "a", points: 999 });
    expect(sent.length).toBe(before);
    expect(game.getState().seats.every((s) => s.score === 0)).toBe(true);
  });

  it("cuts an uploaded photo at 4:3 / 3:4 through Cloudinary's c_fill, and keeps it off the end screen", () => {
    const url = "https://res.cloudinary.com/demo/image/upload/v1/playroom/temp/abcdef_x.jpg";
    const { init, game, ctx, ended } = setup({
      pieceCount: 12,
      image: { source: "upload", url, publicId: "playroom/temp/abcdef_x", width: 3024, height: 4032 },
    });
    expect(init.imageWidth).toBe(1200);
    expect(init.imageHeight).toBe(1600);
    expect(init.imageUrl).toBe(
      "https://res.cloudinary.com/demo/image/upload/c_fill,w_1200,h_1600,q_auto,f_auto/v1/playroom/temp/abcdef_x.jpg",
    );
    vi.useFakeTimers();
    // Time-up isn't set, so end it by finishing every piece.
    for (const p of game.getState().pieces) {
      const truth = generatePuzzle({ seed: init.seed, imageWidth: 1200, imageHeight: 1600, pieceCount: 12 }).pieces[p.id]!;
      game.onEvent(ctx, "a", E.PieceGrab, { pieceId: p.id });
      game.onEvent(ctx, "a", E.PieceDrop, { pieceId: p.id, x: truth.x, y: truth.y });
    }
    expect(ended()?.extra?.jigsaw?.imageUrl).toBe("");
  });

  describe("rotation", () => {
    const rotSetup = () => setup({ pieceCount: 12, rotation: true });

    it("starts pieces at seeded turns and sends them in jigsaw:init", () => {
      const { init, puzzle } = rotSetup();
      expect(init.rotation).toBe(true);
      expect(init.pieces.map((p) => p.r)).toEqual(puzzle.pieces.map((p) => p.startRotation));
    });

    it("turns a free or own group, broadcasts the new turn and position, and refuses others' groups", () => {
      const { game, ctx, of } = rotSetup();
      const before = game.getState().pieces[3]!.r;
      game.onEvent(ctx, "a", E.PieceRotate, { pieceId: 3 });
      const rotated = of(E.PieceRotated);
      expect(rotated).toHaveLength(1);
      expect(rotated[0]!.payload).toMatchObject({ pieceId: 3, rotation: (before + 1) % 4, by: "a" });
      expect(game.getState().pieces[3]!.r).toBe((before + 1) % 4);

      game.onEvent(ctx, "b", E.PieceGrab, { pieceId: 3 });
      game.onEvent(ctx, "a", E.PieceRotate, { pieceId: 3 });
      expect(of(E.PieceRotated)).toHaveLength(1);
      expect(of(E.GrabDenied).at(-1)).toMatchObject({ to: "a", payload: { pieceId: 3, heldBy: "b" } });
      game.onEvent(ctx, "b", E.PieceRotate, { pieceId: 3, around: "piece" });
      expect(of(E.PieceRotated)).toHaveLength(2);
    });

    it("places a piece only once it is turned back to 0", () => {
      const { game, ctx, puzzle, of } = rotSetup();
      const id = puzzle.pieces.findIndex((p) => p.startRotation !== 0);
      const truth = puzzle.pieces[id]!;
      game.onEvent(ctx, "a", E.PieceGrab, { pieceId: id });
      game.onEvent(ctx, "a", E.PieceDrop, { pieceId: id, x: truth.x, y: truth.y });
      expect(of(E.PiecePlaced)).toHaveLength(0);
      while (game.getState().pieces[id]!.r !== 0) {
        vi.advanceTimersByTime(1000);
        game.onEvent(ctx, "a", E.PieceRotate, { pieceId: id });
      }
      game.onEvent(ctx, "a", E.PieceGrab, { pieceId: id });
      game.onEvent(ctx, "a", E.PieceDrop, { pieceId: id, x: truth.x + 3, y: truth.y });
      expect(of(E.PiecePlaced).map((s) => (s.payload as { pieceId: number }).pieceId)).toEqual([id]);
    });

    it("ignores turns with rotation off, and rate-limits them", () => {
      const off = setup({ pieceCount: 12 });
      off.game.onEvent(off.ctx, "a", E.PieceRotate, { pieceId: 3 });
      expect(off.of(E.PieceRotated)).toHaveLength(0);
      const on = rotSetup();
      for (let i = 0; i < 20; i++) on.game.onEvent(on.ctx, "a", E.PieceRotate, { pieceId: 3 });
      expect(on.of(E.PieceRotated)).toHaveLength(8);
    });
  });
});
