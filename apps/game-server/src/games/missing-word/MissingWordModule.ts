import {
  MISSING_WORD_CLIENT_EVENTS,
  MISSING_WORD_LEVELS,
  MISSING_WORD_SLUG,
  MISSING_WORD_STREAK as STREAK,
  MissingWordEvents,
  missingWordSelectSchema,
  missingWordSettingsSchema,
  type MissingWordSettings,
  type MissingWordState,
} from "@playroom/shared";
import { RateLimiter } from "../../lib/rate-limit.ts";
import type { GameContext, GameModule, GameModuleFactory } from "../GameModule.ts";
import { buildPuzzle, lineCells } from "./grid.ts";

type Word = { word: string; hint: string; foundBy: string | null; cells: number[] };
type Entry = {
  userId: string;
  name: string;
  score: number;
  found: number;
  streak: number;
  bestStreak: number;
  lastFoundAt: number;
};

export class MissingWordModule implements GameModule<MissingWordSettings, MissingWordState> {
  readonly slug = MISSING_WORD_SLUG;
  readonly events = MISSING_WORD_CLIENT_EVENTS;

  private readonly entries = new Map<string, Entry>();
  private readonly limiter = new RateLimiter(5, 1000);
  private readonly dragLimiter = new RateLimiter(20, 1000);
  private words: Word[] = [];
  private grid = "";
  private category = "";
  private size = 8;
  private points = 10;
  private endsAt: number | null = null;
  private over = false;
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly now: () => number = Date.now,
    private readonly random: () => number = Math.random,
  ) {}

  onInit(ctx: GameContext<MissingWordSettings>) {
    const { difficulty, timeLimit } = missingWordSettingsSchema.parse(ctx.settings ?? {});
    const level = MISSING_WORD_LEVELS[difficulty];
    const puzzle = buildPuzzle(difficulty, level.size, level.words, level.blanks, this.random);
    this.size = level.size;
    this.points = level.points;
    this.grid = puzzle.grid;
    this.category = puzzle.category;
    this.words = puzzle.entries.map((e) => ({ ...e, foundBy: null, cells: [] }));
    for (const p of ctx.players()) this.ensureEntry(p.id, p.name);
    if (timeLimit !== null) {
      const ms = timeLimit * 60_000;
      this.endsAt = this.now() + ms;
      this.timer = setTimeout(() => this.finish(ctx), ms);
    }
    ctx.broadcast(MissingWordEvents.State, this.getState());
  }

  onJoin(ctx: GameContext<MissingWordSettings>, userId: string) {
    const p = ctx.players().find((x) => x.id === userId);
    if (p) this.ensureEntry(p.id, p.name);
    ctx.sendTo(userId, MissingWordEvents.State, this.getState());
  }

  onEvent(ctx: GameContext<MissingWordSettings>, userId: string, event: string, payload: unknown) {
    if (this.over) return;
    const parsed = missingWordSelectSchema.safeParse(payload);
    const entry = this.entries.get(userId);
    const now = this.now();
    if (!parsed.success || !entry || (this.endsAt !== null && now >= this.endsAt)) return;
    const { from, to } = parsed.data;
    const cells = lineCells(from, to, this.size);

    if (event === MissingWordEvents.Drag) {
      if (!cells || !this.dragLimiter.take(userId, now)) return;
      ctx.broadcast(MissingWordEvents.Drag, { userId, line: { from, to } }, { except: userId });
      return;
    }
    if (event !== MissingWordEvents.Select) return;

    // The drag is over, whatever the result.
    ctx.broadcast(MissingWordEvents.Drag, { userId, line: null }, { except: userId });
    if (!cells || cells.length < 2 || !this.limiter.take(userId, now)) return;

    const text = cells.map((c) => this.grid[c]).join("");
    const backwards = [...text].reverse().join("");
    const match = this.words.find((w) => !w.foundBy && (w.word === text || w.word === backwards));
    if (!match) {
      ctx.sendTo(userId, MissingWordEvents.Wrong, {});
      return;
    }

    match.foundBy = userId;
    match.cells = cells;
    const continues = entry.streak > 0 && now - entry.lastFoundAt <= STREAK.windowMs;
    entry.streak = continues ? entry.streak + 1 : 1;
    entry.bestStreak = Math.max(entry.bestStreak, entry.streak);
    entry.lastFoundAt = now;
    entry.found += 1;
    entry.score += Math.round(this.points * (entry.streak >= STREAK.from ? STREAK.multiplier : 1));
    ctx.broadcast(MissingWordEvents.State, this.getState());
    if (this.words.every((w) => w.foundBy)) this.finish(ctx);
  }

  onLeave() {
    // A leaver keeps their score; the platform saves it at game over.
  }

  onDisconnect(ctx: GameContext<MissingWordSettings>, userId: string) {
    ctx.broadcast(MissingWordEvents.Drag, { userId, line: null });
  }

  getState(): MissingWordState {
    const now = this.now();
    return {
      size: this.size,
      grid: this.grid,
      category: this.category,
      remainingMs: this.endsAt === null ? null : Math.max(0, Math.round(this.endsAt - now)),
      // The full word is only sent once someone has found it.
      words: this.words.map((w) => ({ hint: w.foundBy ? w.word : w.hint, foundBy: w.foundBy, cells: w.cells })),
      scores: [...this.entries.values()].map((e) => {
        const streakMs = e.streak > 0 ? Math.max(0, Math.round(e.lastFoundAt + STREAK.windowMs - now)) : 0;
        return { userId: e.userId, name: e.name, score: e.score, streak: streakMs > 0 ? e.streak : 0, streakMs };
      }),
    };
  }

  dispose() {
    this.over = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private ensureEntry(userId: string, name: string) {
    if (this.entries.has(userId)) return;
    this.entries.set(userId, { userId, name, score: 0, found: 0, streak: 0, bestStreak: 0, lastFoundAt: 0 });
  }

  private finish(ctx: GameContext<MissingWordSettings>) {
    if (this.over) return;
    this.dispose();
    ctx.endGame(
      [...this.entries.values()].map((e) => ({
        userId: e.userId,
        score: e.score,
        placed: e.found,
        bestStreak: e.bestStreak,
      })),
    );
  }
}

export const createMissingWord: GameModuleFactory = () => new MissingWordModule();