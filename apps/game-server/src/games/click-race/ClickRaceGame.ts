import {
  CLICK_RACE_BROADCASTS_PER_SEC,
  CLICK_RACE_MAX_CLICKS_PER_SEC,
  CLICK_RACE_ROUND_SEC,
  ClickRaceEvents,
  clickRaceClickSchema,
  type ClickRaceSettings,
  type ClickRaceState,
} from "@playroom/shared";
import { RateLimiter } from "../../lib/rate-limit.ts";
import type { GameContext, GameModule, GameModuleFactory } from "../GameModule.ts";

type Entry = { userId: string; name: string; image: string | null; score: number };

/**
 * 30-second round; every accepted click is +1. The server counts clicks, so the
 * client never sends a score. Scores go out at most 10 times a second.
 */
export class ClickRaceGame implements GameModule<ClickRaceSettings, ClickRaceState> {
  readonly slug = "click-race";
  readonly events = [ClickRaceEvents.Click] as const;

  private readonly durationMs = CLICK_RACE_ROUND_SEC * 1000;
  private readonly entries = new Map<string, Entry>();
  private readonly limiter = new RateLimiter(CLICK_RACE_MAX_CLICKS_PER_SEC, 1000);
  private endsAt = 0;
  private dirty = false;
  private over = false;
  private roundTimer: NodeJS.Timeout | null = null;
  private broadcastTimer: NodeJS.Timeout | null = null;

  constructor(private readonly now: () => number = Date.now) {}

  onInit(ctx: GameContext<ClickRaceSettings>) {
    for (const player of ctx.players()) this.ensureEntry(player.id, player.name, player.image);
    this.endsAt = this.now() + this.durationMs;
    this.roundTimer = setTimeout(() => this.finish(ctx), this.durationMs);
    this.broadcastTimer = setInterval(() => {
      if (!this.dirty) return;
      this.dirty = false;
      ctx.broadcast(ClickRaceEvents.State, this.getState());
    }, 1000 / CLICK_RACE_BROADCASTS_PER_SEC);
    ctx.broadcast(ClickRaceEvents.State, this.getState());
  }

  onJoin(ctx: GameContext<ClickRaceSettings>, userId: string) {
    const player = ctx.players().find((p) => p.id === userId);
    if (player) this.ensureEntry(player.id, player.name, player.image);
    ctx.sendTo(userId, ClickRaceEvents.State, this.getState());
  }

  onEvent(_ctx: GameContext<ClickRaceSettings>, userId: string, event: string, payload: unknown) {
    if (event !== ClickRaceEvents.Click || this.over) return;
    if (!clickRaceClickSchema.safeParse(payload).success) return;
    const entry = this.entries.get(userId);
    if (!entry || this.now() >= this.endsAt) return;
    // Over 15 in the last second: ignored, not queued.
    if (!this.limiter.take(userId, this.now())) return;
    entry.score += 1;
    this.dirty = true;
  }

  onLeave() {
    // A leaver keeps their score; it's still saved and shown at the end.
  }

  getState(): ClickRaceState {
    return {
      remainingMs: Math.max(0, Math.round(this.endsAt - this.now())),
      durationSec: CLICK_RACE_ROUND_SEC,
      scores: [...this.entries.values()].map((e) => ({ ...e })),
    };
  }

  dispose() {
    this.over = true;
    if (this.roundTimer) clearTimeout(this.roundTimer);
    if (this.broadcastTimer) clearInterval(this.broadcastTimer);
    this.roundTimer = null;
    this.broadcastTimer = null;
  }

  private finish(ctx: GameContext<ClickRaceSettings>) {
    this.dispose();
    ctx.broadcast(ClickRaceEvents.State, this.getState());
    ctx.endGame(
      [...this.entries.values()].map((e) => ({ userId: e.userId, score: e.score, placed: 0 })),
    );
  }

  private ensureEntry(userId: string, name: string, image: string | null) {
    const existing = this.entries.get(userId);
    if (existing) {
      existing.name = name;
      existing.image = image;
      return;
    }
    this.entries.set(userId, { userId, name, image, score: 0 });
    this.dirty = true;
  }
}

export const createClickRace: GameModuleFactory = () => new ClickRaceGame();
