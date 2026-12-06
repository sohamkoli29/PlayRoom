import {
  JIGSAW_POINTS as P,
  JIGSAW_STREAK_FROM,
  JIGSAW_STREAK_MULTIPLIER,
  JIGSAW_STREAK_WINDOW_MS,
  type BadgeId,
} from "@playroom/shared";

// The co-op jigsaw's points rules (doc: "Game 1: Co-op Jigsaw → Points"). Pure:
// no sockets, no timers. JigsawGame feeds it what the board decided, with the
// time, and sends out what it returns. Nothing here ever takes points away.

export type PieceKind = "corner" | "edge" | "inner";

export type PlayerTally = {
  score: number;
  /** Pieces this player placed. */
  placed: number;
  /** Edge and corner pieces this player placed (Edge Master). */
  edgePieces: number;
  /** Join events off the board (Team Player). */
  joins: number;
  /** Placements in the current streak; 0 once it has run out. */
  streak: number;
  bestStreak: number;
  /** When this player last placed a piece, or null. */
  lastPlacementAt: number | null;
};

export type PlacementScore = {
  /** Points for each newly placed piece, in the order given. */
  pieces: { pieceId: number; points: number }[];
  total: number;
  /** 1, or the streak multiplier when it applied. */
  multiplier: number;
  /** The player's streak after this placement. */
  streak: number;
};

/** Base points for one piece: +10, plus +15 for a corner or else +5 for an edge. */
export function basePoints(kind: PieceKind): number {
  if (kind === "corner") return P.placed + P.cornerBonus;
  if (kind === "edge") return P.placed + P.edgeBonus;
  return P.placed;
}

/** The streak a placement at `now` makes, given the player's tally before it. */
export function nextStreak(tally: Pick<PlayerTally, "streak" | "lastPlacementAt">, now: number): number {
  const continues =
    tally.streak > 0 &&
    tally.lastPlacementAt !== null &&
    now - tally.lastPlacementAt <= JIGSAW_STREAK_WINDOW_MS;
  return continues ? tally.streak + 1 : 1;
}

export function multiplierFor(streak: number): number {
  return streak >= JIGSAW_STREAK_FROM ? JIGSAW_STREAK_MULTIPLIER : 1;
}

/**
 * One game's scores. A drop that places pieces is one placement for the streak,
 * however many pieces it locks in; each piece is scored once, ever.
 */
export class JigsawScoring {
  private readonly tallies = new Map<string, PlayerTally>();
  private readonly scored = new Set<number>();
  private lastPlacer: string | null = null;
  private finishPaid = false;

  /** `kinds[pieceId]` is each piece's kind (jigsaw-core's Piece.type). */
  constructor(private readonly kinds: readonly PieceKind[]) {}

  /** A player's tally, created empty the first time. */
  tally(userId: string): PlayerTally {
    let tally = this.tallies.get(userId);
    if (!tally) {
      tally = { score: 0, placed: 0, edgePieces: 0, joins: 0, streak: 0, bestStreak: 0, lastPlacementAt: null };
      this.tallies.set(userId, tally);
    }
    return tally;
  }

  all(): ReadonlyMap<string, Readonly<PlayerTally>> {
    return this.tallies;
  }

  /**
   * `userId` dropped a group that locked `pieceIds` into place at `now`. Pieces
   * already scored, or unknown, earn nothing. Returns null if nothing was new.
   */
  placement(userId: string, pieceIds: readonly number[], now: number): PlacementScore | null {
    const fresh = pieceIds.filter((id) => this.kinds[id] !== undefined && !this.scored.has(id));
    if (fresh.length === 0) return null;
    const tally = this.tally(userId);
    const streak = nextStreak(tally, now);
    const multiplier = multiplierFor(streak);

    const pieces = fresh.map((pieceId) => {
      this.scored.add(pieceId);
      const kind = this.kinds[pieceId]!;
      if (kind !== "inner") tally.edgePieces++;
      return { pieceId, points: Math.round(basePoints(kind) * multiplier) };
    });
    const total = pieces.reduce((sum, p) => sum + p.points, 0);

    tally.score += total;
    tally.placed += fresh.length;
    tally.streak = streak;
    tally.bestStreak = Math.max(tally.bestStreak, streak);
    tally.lastPlacementAt = now;
    this.lastPlacer = userId;
    return { pieces, total, multiplier, streak };
  }

  /** `userId` joined correct neighbours off the board: +5 for the join event. */
  join(userId: string): number {
    const tally = this.tally(userId);
    tally.joins++;
    tally.score += P.join;
    return P.join;
  }

  /** Ends every streak that has gone more than the window without a placement. Returns whose ended. */
  expireStreaks(now: number): string[] {
    const ended: string[] = [];
    for (const [userId, tally] of this.tallies) {
      if (tally.streak > 0 && tally.lastPlacementAt !== null && now - tally.lastPlacementAt > JIGSAW_STREAK_WINDOW_MS) {
        tally.streak = 0;
        ended.push(userId);
      }
    }
    return ended;
  }

  /**
   * The puzzle is over: +50 to every player still in the room, only when it was
   * completed (no bonus when the time ran out), and only once. Returns who got it.
   */
  finish(presentIds: readonly string[], completed: boolean): string[] {
    if (!completed || this.finishPaid) return [];
    this.finishPaid = true;
    for (const userId of presentIds) this.tally(userId).score += P.finished;
    return [...presentIds];
  }

  /**
   * Badges at game over. Each goes to everyone tied on the highest count, and
   * only when that count is above 0. Finisher needs a completed puzzle.
   */
  badges(completed: boolean): Map<string, BadgeId[]> {
    const result = new Map<string, BadgeId[]>([...this.tallies.keys()].map((id) => [id, []]));
    const award = (badge: BadgeId, count: (t: PlayerTally) => number) => {
      const best = Math.max(0, ...[...this.tallies.values()].map(count));
      if (best <= 0) return;
      for (const [userId, tally] of this.tallies) if (count(tally) === best) result.get(userId)!.push(badge);
    };
    award("mvp", (t) => t.score);
    award("edge-master", (t) => t.edgePieces);
    award("speed-demon", (t) => t.bestStreak);
    award("team-player", (t) => t.joins);
    if (completed && this.lastPlacer) result.get(this.lastPlacer)?.push("finisher");
    return result;
  }
}
