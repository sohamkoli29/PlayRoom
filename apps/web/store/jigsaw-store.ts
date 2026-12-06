import { create } from "zustand";
import { Board, type Point, type Puzzle } from "@playroom/jigsaw-core";
import type { JigsawSeat, JigsawStatePayload } from "@playroom/shared";

/** What a local drop did, so the board can animate it. */
export type DropResult =
  | { kind: "moved" }
  | { kind: "joined"; pieceIds: number[] }
  | { kind: "placed"; pieceIds: number[] };

/** One line in the live "who placed what" feed. */
export type FeedEntry = { key: number; by: string; kind: "placed" | "joined"; count: number; at: number };

const MAX_FEED = 30;
/** piece:placed arrives once per piece; a burst from one drop becomes one feed line. */
const FEED_MERGE_MS = 400;

type JigsawState = {
  puzzle: Puzzle | null;
  /** The rules engine; read it, but change it only through the actions below. */
  board: Board | null;
  /** Current top-left of each piece's cell, by piece id (board units). */
  positions: Point[];
  /** Pieces locked in their final spot: no more dragging. */
  locked: boolean[];
  placed: number;
  startedAt: number | null;
  finishedAt: number | null;
  /** Multiplayer: local clock time the time limit runs out, or null. */
  endsAt: number | null;
  /** Multiplayer: grabbed piece id → the user holding its group. */
  held: Record<number, string>;
  seats: JigsawSeat[];
  feed: FeedEntry[];
  /** Pieces to glow (just snapped, joined or placed). */
  glow: { key: number; ids: number[] } | null;
  /** Multiplayer: the server refused our last grab (the board snaps the piece back). */
  denied: { key: number; pieceId: number; heldBy: string | null } | null;

  /** Single player: a fresh board from the seeded start. */
  load: (puzzle: Puzzle) => void;
  /** Multiplayer: the server's full snapshot (jigsaw:init or jigsaw:state). */
  hydrate: (puzzle: Puzzle, state: JigsawStatePayload) => void;
  /** The pieces that move together with `pieceId`. */
  groupMembers: (pieceId: number) => number[];
  /** Single player: `pieceId` was dropped at (x, y); the store decides what happens. */
  drop: (pieceId: number, x: number, y: number) => DropResult;
  /** Moves `pieceId`'s group so it is at (x, y) (a remote move, or our own drop). */
  moveGroup: (pieceId: number, x: number, y: number) => void;
  applySnapped: (groupId: number, pieceIds: number[], x: number, y: number, by: string) => void;
  applyPlaced: (pieceId: number, by: string) => void;
  setHeld: (pieceId: number, by: string | null) => void;
  setSeats: (seats: JigsawSeat[]) => void;
  clearGlow: () => void;
  setDenied: (pieceId: number, heldBy: string | null) => void;
};

/** Copies the board into the store after a change, so React re-renders. */
function fromBoard(board: Board) {
  return { positions: board.positions(), locked: board.placedList(), placed: board.placedCount };
}

let feedKey = 0;
function addFeed(feed: FeedEntry[], by: string, kind: FeedEntry["kind"], count: number): FeedEntry[] {
  const now = Date.now();
  const last = feed.at(-1);
  if (last && last.by === by && last.kind === kind && now - last.at < FEED_MERGE_MS) {
    return [...feed.slice(0, -1), { ...last, count: last.count + count, at: now }];
  }
  return [...feed, { key: ++feedKey, by, kind, count, at: now }].slice(-MAX_FEED);
}

/**
 * Jigsaw board state. Single player (/dev/jigsaw) runs the rules locally with
 * `drop`; in a room the game server decides and this store applies its events.
 * Both use the same jigsaw-core Board, so the rules can't drift apart.
 */
export const useJigsawStore = create<JigsawState>()((set, get) => ({
  puzzle: null,
  board: null,
  positions: [],
  locked: [],
  placed: 0,
  startedAt: null,
  finishedAt: null,
  endsAt: null,
  held: {},
  seats: [],
  feed: [],
  glow: null,
  denied: null,

  load: (puzzle) => {
    const board = new Board(puzzle);
    set({
      puzzle,
      board,
      ...fromBoard(board),
      startedAt: Date.now(),
      finishedAt: null,
      endsAt: null,
      held: {},
      seats: [],
      feed: [],
      glow: null,
      denied: null,
    });
  },

  hydrate: (puzzle, state) => {
    const same = get().puzzle === puzzle;
    const board = same && get().board ? get().board! : new Board(puzzle);
    board.restore(state.pieces);
    const now = Date.now();
    set({
      puzzle,
      board,
      ...fromBoard(board),
      startedAt: now - state.elapsedMs,
      finishedAt: board.complete ? now : null,
      endsAt: state.remainingMs === null ? null : now + state.remainingMs,
      held: Object.fromEntries(state.held.map((h) => [h.pieceId, h.by])),
      seats: state.seats,
      // The feed only covers what this tab saw live; keep it across resyncs.
      feed: same ? get().feed : [],
    });
  },

  groupMembers: (pieceId) => get().board?.groupMembers(pieceId) ?? [pieceId],

  drop: (pieceId, x, y) => {
    const { board } = get();
    if (!board || board.isPlaced(pieceId)) return { kind: "moved" };
    const outcome = board.drop(pieceId, x, y);
    const finishedAt = board.complete ? Date.now() : null;
    set({ ...fromBoard(board), finishedAt });
    if (outcome.placed.length > 0) return { kind: "placed", pieceIds: outcome.placed };
    if (outcome.joined) return { kind: "joined", pieceIds: outcome.joined.pieceIds };
    return { kind: "moved" };
  },

  moveGroup: (pieceId, x, y) => {
    const { board } = get();
    if (!board?.has(pieceId)) return;
    board.moveTo(pieceId, x, y);
    set(fromBoard(board));
  },

  applySnapped: (groupId, pieceIds, x, y, by) => {
    const { board } = get();
    if (!board) return;
    board.applyJoin(groupId, pieceIds, { x, y });
    set((s) => ({
      ...fromBoard(board),
      feed: addFeed(s.feed, by, "joined", pieceIds.length),
      glow: { key: Date.now(), ids: pieceIds },
    }));
  },

  applyPlaced: (pieceId, by) => {
    const { board } = get();
    if (!board?.has(pieceId) || board.isPlaced(pieceId)) return;
    board.applyPlaced(pieceId);
    set((s) => {
      const glowIds = s.glow && Date.now() - s.glow.key < FEED_MERGE_MS ? [...s.glow.ids, pieceId] : [pieceId];
      return {
        ...fromBoard(board),
        finishedAt: board.complete ? Date.now() : null,
        feed: addFeed(s.feed, by, "placed", 1),
        seats: s.seats.map((seat) => (seat.userId === by ? { ...seat, placed: seat.placed + 1 } : seat)),
        glow: { key: s.glow?.key && glowIds.length > 1 ? s.glow.key : Date.now(), ids: glowIds },
      };
    });
  },

  setHeld: (pieceId, by) =>
    set((s) => {
      const held = { ...s.held };
      if (by === null) delete held[pieceId];
      else held[pieceId] = by;
      return { held };
    }),

  setSeats: (seats) => set({ seats }),
  clearGlow: () => set({ glow: null }),
  setDenied: (pieceId, heldBy) => set({ denied: { key: Date.now(), pieceId, heldBy } }),
}));
