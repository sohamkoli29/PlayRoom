import { Board, generatePuzzle, randomSeed, type Puzzle } from "@playroom/jigsaw-core";
import {
  JIGSAW_LOCK_IDLE_MS,
  JIGSAW_MOVES_PER_SEC,
  JIGSAW_ROTATES_PER_SEC,
  JIGSAW_MOVE_TICK_MS,
  JigsawEvents as E,
  JIGSAW_CLIENT_EVENTS,
  SEAT_COLOURS,
  cloudinaryFillUrl,
  jigsawSettingsSchema,
  jigsawUnplayableReason,
  pieceDropSchema,
  pieceGrabSchema,
  pieceMoveSchema,
  pieceRotateSchema,
  posterOrDefault,
  uploadPuzzleSize,
  type GameOverPayload,
  type JigsawSeat,
  type JigsawSettings,
  type JigsawStatePayload,
  type PieceGrabDeniedPayload,
  type PieceHeldPayload,
  type PieceMovedPayload,
  type PiecePlacedPayload,
  type PieceRotatedPayload,
  type PieceSnappedPayload,
  type ScoreUpdatePayload,
} from "@playroom/shared";
import { RateLimiter } from "../../lib/rate-limit.ts";
import type { GameContext, GameModule, GameModuleFactory } from "../GameModule.ts";
import { LockTable } from "./locks.ts";
import { JigsawScoring } from "./scoring.ts";

type Ctx = GameContext<unknown>;
type Seat = { userId: string; name: string; colour: number };
type Clock = {
  now: () => number;
  setTimeout: (fn: () => void, ms: number) => NodeJS.Timeout;
  setInterval: (fn: () => void, ms: number) => NodeJS.Timeout;
};

const realClock: Clock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  setInterval: (fn, ms) => setInterval(fn, ms),
};

/** How far past the scattered pieces a piece may be dragged, in cells. */
const PLAY_AREA_MARGIN_CELLS = 2;
/** Idle locks and run-out streaks are checked this often. */
const SWEEP_MS = 1_000;

/**
 * Co-op jigsaw, server-authoritative (doc: "Game 1: Co-op Jigsaw → Multiplayer rules").
 * The server holds every piece position, group and lock, and decides every snap,
 * join and placement from drop coordinates. Live state stays in memory only.
 */
export class JigsawGame implements GameModule<unknown, JigsawStatePayload> {
  readonly slug = "jigsaw";
  readonly events = JIGSAW_CLIENT_EVENTS;

  private settings: JigsawSettings = jigsawSettingsSchema.parse({});
  private puzzle: Puzzle | null = null;
  private board: Board | null = null;
  private scoring = new JigsawScoring([]);
  private imageUrl = "";
  /** True for an uploaded photo: it is deleted at game over, so the end screen doesn't link it. */
  private imageIsUpload = false;
  private startedAt = 0;
  private endsAt: number | null = null;
  private over = false;
  private readonly locks = new LockTable(JIGSAW_LOCK_IDLE_MS);
  private readonly seats = new Map<string, Seat>();
  private readonly limiter = new RateLimiter(JIGSAW_MOVES_PER_SEC, 1000);
  private readonly rotateLimiter = new RateLimiter(JIGSAW_ROTATES_PER_SEC, 1000);
  /** Latest move per player, sent to the others on the next tick. */
  private readonly pendingMoves = new Map<string, PieceMovedPayload>();
  private readonly timers: NodeJS.Timeout[] = [];

  constructor(private readonly clock: Clock = realClock) {}

  validateSettings(raw: unknown): string | null {
    const parsed = jigsawSettingsSchema.safeParse(raw ?? {});
    if (!parsed.success) return parsed.error.issues[0]?.message ?? "Invalid jigsaw settings";
    return jigsawUnplayableReason(parsed.data);
  }

  onInit(ctx: Ctx) {
    this.settings = jigsawSettingsSchema.parse(ctx.settings ?? {});
    const image = this.puzzleImage();
    this.imageUrl = image.url;
    this.puzzle = generatePuzzle({
      seed: randomSeed(),
      imageWidth: image.width,
      imageHeight: image.height,
      pieceCount: this.settings.pieceCount,
      knobStyle: this.settings.knobStyle,
      knobsPerEdge: this.settings.knobsPerEdge,
      cutStyle: this.settings.cutStyle,
      rotation: this.settings.rotation,
    });
    this.board = new Board(this.puzzle);
    this.scoring = new JigsawScoring(this.puzzle.pieces.map((p) => p.type));
    this.startedAt = this.clock.now();
    for (const player of ctx.players()) this.ensureSeat(player.id, player.name);

    this.timers.push(this.clock.setInterval(() => this.flushMoves(ctx), JIGSAW_MOVE_TICK_MS));
    this.timers.push(
      this.clock.setInterval(() => {
        this.releaseIdleLocks(ctx);
        this.expireStreaks(ctx);
      }, SWEEP_MS),
    );
    if (this.settings.timeLimit !== null) {
      const ms = this.settings.timeLimit * 60_000;
      this.endsAt = this.startedAt + ms;
      this.timers.push(this.clock.setTimeout(() => this.finish(ctx, "time-up"), ms));
    }
    ctx.broadcast(E.Init, this.getState());
  }

  onJoin(ctx: Ctx, userId: string) {
    if (!this.board) return;
    const player = ctx.players().find((p) => p.id === userId);
    if (player && this.ensureSeat(player.id, player.name)) {
      ctx.broadcast(E.Seats, { seats: this.seatList() });
    }
    ctx.sendTo(userId, E.State, this.getState());
  }

  onEvent(ctx: Ctx, userId: string, event: string, payload: unknown) {
    if (this.over || !this.board) return;
    switch (event) {
      case E.PieceGrab: {
        const parsed = pieceGrabSchema.safeParse(payload);
        if (parsed.success) this.grab(ctx, userId, parsed.data.pieceId);
        return;
      }
      case E.PieceMove: {
        const parsed = pieceMoveSchema.safeParse(payload);
        if (parsed.success) this.move(userId, parsed.data.pieceId, parsed.data.x, parsed.data.y);
        return;
      }
      case E.PieceDrop: {
        const parsed = pieceDropSchema.safeParse(payload);
        if (parsed.success) this.drop(ctx, userId, parsed.data.pieceId, parsed.data.x, parsed.data.y);
        return;
      }
      case E.PieceRotate: {
        const parsed = pieceRotateSchema.safeParse(payload);
        if (parsed.success) this.rotate(ctx, userId, parsed.data.pieceId, parsed.data.around);
        return;
      }
    }
  }

  onLeave(ctx: Ctx, userId: string) {
    // The seat stays: their score and placed count are still saved at game over.
    this.releaseLocksOf(ctx, userId);
    this.limiter.forget(userId);
    this.rotateLimiter.forget(userId);
  }

  onDisconnect(ctx: Ctx, userId: string) {
    this.releaseLocksOf(ctx, userId);
  }

  getState(): JigsawStatePayload {
    const puzzle = this.puzzle;
    const board = this.board;
    if (!puzzle || !board) throw new Error("Jigsaw not started");
    const now = this.clock.now();
    return {
      seed: puzzle.seed,
      cols: puzzle.cols,
      rows: puzzle.rows,
      pieceCount: this.settings.pieceCount,
      knobStyle: puzzle.knobStyle,
      knobsPerEdge: puzzle.knobsPerEdge,
      cutStyle: puzzle.cutStyle,
      rotation: puzzle.rotation,
      imageUrl: this.imageUrl,
      imageWidth: puzzle.width,
      imageHeight: puzzle.height,
      ghostImage: this.settings.ghostImage,
      elapsedMs: Math.max(0, Math.round(now - this.startedAt)),
      remainingMs: this.endsAt === null ? null : Math.max(0, Math.round(this.endsAt - now)),
      pieces: board.snapshot(),
      held: this.locks.all().map((lock) => ({ pieceId: lock.pieceId, by: lock.userId })),
      seats: this.seatList(),
    };
  }

  dispose() {
    this.over = true;
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.length = 0;
    this.locks.clear();
    this.pendingMoves.clear();
  }

  // ---------- rules ----------

  private grab(ctx: Ctx, userId: string, pieceId: number) {
    const board = this.board!;
    if (!board.has(pieceId)) return;
    const groupId = board.groupOf(pieceId);
    const deny = (heldBy: string | null) =>
      ctx.sendTo(userId, E.GrabDenied, { pieceId, heldBy } satisfies PieceGrabDeniedPayload);
    if (board.isPlaced(pieceId)) return deny(null);
    const current = this.locks.get(groupId);
    if (current && current.userId !== userId) return deny(current.userId);

    // One group per player: grabbing another lets go of the first.
    const previous = this.locks.heldBy(userId);
    if (previous && previous.groupId !== groupId) this.release(ctx, previous.groupId);
    // Re-grabbing the same group by another of its pieces: the outline moves with it.
    if (current && current.pieceId !== pieceId) this.emitHeld(ctx, current.pieceId, null);
    this.locks.acquire(groupId, pieceId, userId, this.clock.now());
    this.emitHeld(ctx, pieceId, userId);
  }

  private move(userId: string, pieceId: number, x: number, y: number) {
    const board = this.board!;
    if (!board.has(pieceId)) return;
    const groupId = board.groupOf(pieceId);
    const lock = this.locks.get(groupId);
    // Only the lock owner moves a group; anything else is ignored, not queued.
    if (!lock || lock.userId !== userId) return;
    if (!this.limiter.take(userId, this.clock.now())) return;
    const at = this.clamp(x, y);
    board.moveTo(pieceId, at.x, at.y);
    this.locks.touch(groupId, this.clock.now());
    this.pendingMoves.set(userId, { pieceId, x: at.x, y: at.y, by: userId });
  }

  /**
   * A quarter turn (rotation on). Allowed on a group the player holds, or one
   * nobody holds; never on placed pieces. The server turns it and tells everyone
   * the new rotation and where `pieceId` is, so every screen lays the group out alike.
   */
  private rotate(ctx: Ctx, userId: string, pieceId: number, around: "group" | "piece") {
    const board = this.board!;
    if (!this.puzzle!.rotation || !board.has(pieceId)) return;
    const groupId = board.groupOf(pieceId);
    if (board.isPlaced(pieceId)) {
      ctx.sendTo(userId, E.GrabDenied, { pieceId, heldBy: null } satisfies PieceGrabDeniedPayload);
      return;
    }
    const lock = this.locks.get(groupId);
    if (lock && lock.userId !== userId) {
      ctx.sendTo(userId, E.GrabDenied, { pieceId, heldBy: lock.userId } satisfies PieceGrabDeniedPayload);
      return;
    }
    if (!this.rotateLimiter.take(userId, this.clock.now())) return;
    // Turning around the held piece only makes sense while you hold it.
    const pivot = around === "piece" && lock ? "piece" : "group";
    if (!board.rotate(pieceId, pivot)) return;
    if (lock) this.locks.touch(groupId, this.clock.now());
    // The latest move would put the group back where it was before the turn.
    if (lock) this.pendingMoves.delete(userId);
    const at = board.position(pieceId);
    ctx.broadcast(E.PieceRotated, {
      pieceId,
      rotation: board.rotation(pieceId),
      x: at.x,
      y: at.y,
      by: userId,
    } satisfies PieceRotatedPayload);
  }

  private drop(ctx: Ctx, userId: string, pieceId: number, x: number, y: number) {
    const board = this.board!;
    if (!board.has(pieceId)) return;
    const groupId = board.groupOf(pieceId);
    const lock = this.locks.get(groupId);
    if (!lock || lock.userId !== userId) {
      // Their lock ran out (or never existed): put their screen back in step.
      ctx.sendTo(userId, E.State, this.getState());
      return;
    }
    this.locks.release(groupId);
    this.pendingMoves.delete(userId);

    const at = this.clamp(x, y);
    // Groups someone else is holding stay out of any join.
    const outcome = board.drop(pieceId, at.x, at.y, (g) => !this.locks.get(g));
    // Points are decided here, from what the board decided; clients only show them.
    if (outcome.joined) {
      ctx.broadcast(E.PieceSnapped, {
        groupId: outcome.joined.groupId,
        pieceIds: outcome.joined.pieceIds,
        x: outcome.joined.at.x,
        y: outcome.joined.at.y,
        by: userId,
        points: this.scoring.join(userId),
      } satisfies PieceSnappedPayload);
    }
    if (outcome.placed.length > 0) {
      const scored = this.scoring.placement(userId, outcome.placed, this.clock.now());
      const pointsOf = new Map(scored?.pieces.map((p) => [p.pieceId, p.points]));
      for (const id of outcome.placed) {
        ctx.broadcast(E.PiecePlaced, {
          pieceId: id,
          by: userId,
          points: pointsOf.get(id) ?? 0,
          multiplier: scored?.multiplier ?? 1,
        } satisfies PiecePlacedPayload);
      }
    } else if (!outcome.joined) {
      const final = board.position(pieceId);
      ctx.broadcast(E.PieceMoved, { pieceId, x: final.x, y: final.y, by: userId } satisfies PieceMovedPayload);
    }
    if (outcome.joined || outcome.placed.length > 0) this.emitScore(ctx, userId);
    this.emitHeld(ctx, lock.pieceId, null);
    if (board.complete) this.finish(ctx, "completed");
  }

  private finish(ctx: Ctx, reason: NonNullable<GameOverPayload["reason"]>) {
    if (this.over) return;
    const completed = reason === "completed";
    const present = ctx.players().map((p) => p.id).filter((id) => this.seats.has(id));
    for (const userId of this.scoring.finish(present, completed)) this.emitScore(ctx, userId);
    const badges = this.scoring.badges(completed);
    const seats = this.seatList();
    const board = this.board!;
    this.dispose();
    ctx.endGame(
      seats.map((s) => ({
        userId: s.userId,
        score: s.score,
        placed: s.placed,
        bestStreak: s.bestStreak,
        badges: badges.get(s.userId) ?? [],
      })),
      {
        reason,
        placedBy: [...seats]
          .sort((a, b) => b.placed - a.placed)
          .map((s) => ({ userId: s.userId, placed: s.placed })),
        jigsaw: {
          piecesPlaced: board.placedCount,
          piecesTotal: board.size,
          // An uploaded photo is deleted as the game ends: nothing to show.
          imageUrl: this.imageIsUpload ? "" : this.imageUrl,
        },
      },
    );
  }

  // ---------- helpers ----------

  /**
   * The picture to cut: a default poster, or the room's checked upload cropped
   * by Cloudinary (c_fill) to 4:3 or 3:4. validateSettings refused a deleted upload.
   */
  private puzzleImage(): { url: string; width: number; height: number } {
    const image = this.settings.image;
    if (image.source === "upload" && image.url && image.width && image.height) {
      this.imageIsUpload = true;
      const size = uploadPuzzleSize(image.width, image.height);
      return { url: cloudinaryFillUrl(image.url, size.width, size.height), ...size };
    }
    const poster = posterOrDefault(image.source === "poster" ? image.slug : undefined);
    return { url: poster.file, width: poster.width, height: poster.height };
  }

  /** Keeps a dragged piece's cell inside the scatter area plus a margin. */
  private clamp(x: number, y: number) {
    const p = this.puzzle!;
    const margin = PLAY_AREA_MARGIN_CELLS * Math.max(p.cellW, p.cellH);
    const minX = p.bounds.x - margin;
    const minY = p.bounds.y - margin;
    const maxX = p.bounds.x + p.bounds.width + margin - p.cellW;
    const maxY = p.bounds.y + p.bounds.height + margin - p.cellH;
    return { x: Math.min(maxX, Math.max(minX, x)), y: Math.min(maxY, Math.max(minY, y)) };
  }

  private flushMoves(ctx: Ctx) {
    if (this.pendingMoves.size === 0) return;
    for (const [userId, move] of this.pendingMoves) {
      // Volatile: a slow client skips stale positions instead of queueing them.
      ctx.broadcast(E.PieceMoved, move, { except: userId, volatile: true });
    }
    this.pendingMoves.clear();
  }

  private releaseIdleLocks(ctx: Ctx) {
    for (const lock of this.locks.releaseIdle(this.clock.now())) {
      this.pendingMoves.delete(lock.userId);
      this.emitHeld(ctx, lock.pieceId, null);
    }
  }

  private expireStreaks(ctx: Ctx) {
    for (const userId of this.scoring.expireStreaks(this.clock.now())) this.emitScore(ctx, userId);
  }

  private emitScore(ctx: Ctx, userId: string) {
    const t = this.scoring.tally(userId);
    ctx.broadcast(E.ScoreUpdate, {
      userId,
      score: t.score,
      streak: t.streak,
      bestStreak: t.bestStreak,
    } satisfies ScoreUpdatePayload);
  }

  private releaseLocksOf(ctx: Ctx, userId: string) {
    this.pendingMoves.delete(userId);
    for (const lock of this.locks.releaseAllOf(userId)) this.emitHeld(ctx, lock.pieceId, null);
  }

  private release(ctx: Ctx, groupId: number) {
    const lock = this.locks.release(groupId);
    if (lock) this.emitHeld(ctx, lock.pieceId, null);
  }

  private emitHeld(ctx: Ctx, pieceId: number, by: string | null) {
    ctx.broadcast(E.Held, { pieceId, by } satisfies PieceHeldPayload);
  }

  /** Gives a player a seat colour the first time they're seen. Returns true if new. */
  private ensureSeat(userId: string, name: string): boolean {
    const existing = this.seats.get(userId);
    if (existing) {
      existing.name = name;
      return false;
    }
    const used = new Set([...this.seats.values()].map((s) => s.colour));
    const free = SEAT_COLOURS.findIndex((_, i) => !used.has(i));
    const colour = free >= 0 ? free : this.seats.size % SEAT_COLOURS.length;
    this.seats.set(userId, { userId, name, colour });
    return true;
  }

  /** Seats with each player's live score (jigsaw:init, jigsaw:state and jigsaw:seats). */
  private seatList(): JigsawSeat[] {
    return [...this.seats.values()].map((s) => {
      const t = this.scoring.tally(s.userId);
      return { ...s, placed: t.placed, score: t.score, streak: t.streak, bestStreak: t.bestStreak };
    });
  }
}

export const createJigsaw: GameModuleFactory = () => new JigsawGame();
